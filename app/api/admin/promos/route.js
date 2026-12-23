import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { resolvePromoCustomer, emailPromoToCustomer } from "@/lib/promo-customers";
import { FREE_SHIPPING, activeFreeShippingConflict, freeShippingConflictMessage, isFreeShippingPromo, normalizeAppliesTo } from "@/lib/free-shipping-rules";
import { activeFreeShippingPromos, syncFreeShippingPromo } from "@/lib/free-shipping-promo";

// Free Shipping codes (discountType "free_shipping", lib/free-shipping-rules.js): only one can be
// active at a time (a second one is refused with 409), it is never tied to one customer, and after
// every change here the site banner's summary is saved again (syncFreeShippingPromo; on this computer
// it goes to a local file, never to the live database).
async function freeShippingConflict(next) {
  if (!isFreeShippingPromo(next) || next.isActive === false) return null;
  const other = activeFreeShippingConflict(await activeFreeShippingPromos(adminDb), next);
  return other ? Response.json({ error: freeShippingConflictMessage(other), code: "free_shipping_active", conflictId: other.id, conflictCode: other.code }, { status: 409 }) : null;
}

function generateRandomPromoCode(prefix = "APEX") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let randomPart = "";
  for (let i = 0; i < 4; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const yearSuffix = new Date().getFullYear().toString().slice(-2);
  return `${prefix}-${randomPart}${yearSuffix}`.toUpperCase();
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Database not initialized" }, { status: 500 });
    }

    const snapshot = await adminDb.collection("promoCodes")
      .orderBy("createdAt", "desc")
      .get();

    const promos = [];
    snapshot.forEach(doc => {
      promos.push({ id: doc.id, ...doc.data() });
    });

    return Response.json({ promos });
  } catch (error) {
    console.error("GET Admin Promos error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Database not initialized" }, { status: 500 });
    }

    const body = await req.json();
    let {
      code,
      autoGenerate = false,
      prefix = "APEX",
      description = "",
      discountType = "percentage", // "percentage" | "flat" | "free_shipping"
      discountValue = 10,
      scope = "site", // "site" | "category" | "product"
      applicableCategoryIds = [],
      applicableProductIds = [],
      usageType = "one_per_customer", // "one_per_customer" | "multiple_per_customer"
      perCustomerLimit = null,
      maxSiteUses = null,
      minOrderSubtotal = null,
      freeShippingAppliesTo = null, // free_shipping only: "apparel" | "print" | "all"
      startDate = null,
      expiryDate = null,
      isActive = true,
      customerUid = null, // set → only this customer's account can use the code
      sendEmail = false,
      emailMessage = ""
    } = body;

    const isFreeShip = discountType === FREE_SHIPPING;
    const appliesTo = isFreeShip ? normalizeAppliesTo(freeShippingAppliesTo) : null;
    if (isFreeShip && !appliesTo) {
      return Response.json({ error: "Choose what Free Shipping applies to: Custom Apparel, Print Products or All products." }, { status: 400 });
    }
    if (isFreeShip && customerUid) {
      return Response.json({ error: "A Free Shipping code is for everyone (it is shown on the site banner): it can't be tied to one customer." }, { status: 400 });
    }
    const conflict = await freeShippingConflict({ discountType, isActive: Boolean(isActive) });
    if (conflict) return conflict;

    // Customer-specific code: look the customer up on the server (never trust a typed email).
    let customer = null;
    if (customerUid) {
      customer = await resolvePromoCustomer(customerUid);
      if (!customer) {
        return Response.json({ error: "That customer account could not be found." }, { status: 400 });
      }
    }

    // Resolve Code
    let finalCode = "";
    if (autoGenerate || !code || !code.trim()) {
      let attempts = 0;
      while (attempts < 5) {
        finalCode = generateRandomPromoCode(prefix || "APEX");
        const existing = await adminDb.collection("promoCodes")
          .where("code", "==", finalCode)
          .limit(1)
          .get();
        if (existing.empty) break;
        attempts++;
      }
    } else {
      finalCode = code.trim().toUpperCase().replace(/\s+/g, "");
      // Check if duplicate code exists
      const existing = await adminDb.collection("promoCodes")
        .where("code", "==", finalCode)
        .limit(1)
        .get();
      if (!existing.empty) {
        return Response.json({ error: `Promo code "${finalCode}" already exists. Please choose a different code.` }, { status: 400 });
      }
    }

    // Validate inputs
    const numDiscount = isFreeShip ? 0 : parseFloat(discountValue);
    if (!isFreeShip && (isNaN(numDiscount) || numDiscount <= 0)) {
      return Response.json({ error: "Discount value must be greater than zero." }, { status: 400 });
    }

    if (discountType === "percentage" && numDiscount > 100) {
      return Response.json({ error: "Percentage discount cannot exceed 100%." }, { status: 400 });
    }

    if (isFreeShip) {
      scope = "site";
      applicableCategoryIds = [];
      applicableProductIds = [];
    }

    if (scope === "category" && (!applicableCategoryIds || applicableCategoryIds.length === 0)) {
      return Response.json({ error: "Please select at least one category for category-wise promo code." }, { status: 400 });
    }

    if (scope === "product" && (!applicableProductIds || applicableProductIds.length === 0)) {
      return Response.json({ error: "Please select at least one product for product-wise promo code." }, { status: 400 });
    }

    const newPromo = {
      code: finalCode,
      description: description.trim(),
      discountType: isFreeShip ? FREE_SHIPPING : discountType === "flat" ? "flat" : "percentage",
      discountValue: numDiscount,
      scope: ["site", "category", "product"].includes(scope) ? scope : "site",
      applicableCategoryIds: Array.isArray(applicableCategoryIds) ? applicableCategoryIds : [],
      applicableProductIds: Array.isArray(applicableProductIds) ? applicableProductIds.map(String) : [],
      usageType: usageType === "multiple_per_customer" ? "multiple_per_customer" : "one_per_customer",
      perCustomerLimit: usageType === "multiple_per_customer" && perCustomerLimit ? parseInt(perCustomerLimit) : null,
      maxSiteUses: maxSiteUses ? parseInt(maxSiteUses) : null,
      usedCount: 0,
      minOrderSubtotal: minOrderSubtotal ? parseFloat(minOrderSubtotal) : null,
      ...(isFreeShip ? { freeShippingAppliesTo: appliesTo } : {}),
      startDate: startDate || null,
      expiryDate: expiryDate || null,
      isActive: Boolean(isActive),
      customerUid: customer ? customer.uid : null,
      customerEmail: customer ? customer.email : null,
      customerName: customer ? customer.name : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const docRef = adminDb.collection("promoCodes").doc();
    await docRef.set(newPromo);
    const saved = { id: docRef.id, ...newPromo };
    if (isFreeShip) await syncFreeShippingPromo();

    // Optionally email the code to the customer straight away.
    let email = null;
    if (customer && sendEmail) {
      email = await emailPromoToCustomer(docRef, saved, customer, emailMessage);
      if (email.sent) Object.assign(saved, email.fields);
    }

    return Response.json({ success: true, promo: saved, email });
  } catch (error) {
    console.error("POST Admin Promos error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Database not initialized" }, { status: 500 });
    }

    const body = await req.json();
    const { id, ...data } = body;

    if (!id) {
      return Response.json({ error: "Promo code ID is required for updating" }, { status: 400 });
    }

    const promoRef = adminDb.collection("promoCodes").doc(id);
    const docSnap = await promoRef.get();
    if (!docSnap.exists) {
      return Response.json({ error: "Promo code not found" }, { status: 404 });
    }

    const EDITABLE = ["code", "description", "discountType", "discountValue", "scope", "applicableCategoryIds",
      "applicableProductIds", "usageType", "perCustomerLimit", "maxSiteUses", "minOrderSubtotal",
      "startDate", "expiryDate", "isActive", "freeShippingAppliesTo"];
    const updates = { updatedAt: new Date().toISOString() };
    for (const key of EDITABLE) {
      if (data[key] !== undefined) updates[key] = data[key];
    }

    // The promo as it will be once saved: Free Shipping rules (one active, what it covers, no customer).
    const current = docSnap.data() || {};
    const nextType = updates.discountType !== undefined ? updates.discountType : current.discountType;
    const wasFreeShip = isFreeShippingPromo(current);
    if (nextType === FREE_SHIPPING) {
      const appliesTo = normalizeAppliesTo(updates.freeShippingAppliesTo !== undefined ? updates.freeShippingAppliesTo : current.freeShippingAppliesTo);
      if (!appliesTo) {
        return Response.json({ error: "Choose what Free Shipping applies to: Custom Apparel, Print Products or All products." }, { status: 400 });
      }
      const nextCustomer = data.customerUid !== undefined ? data.customerUid : current.customerUid;
      if (nextCustomer) {
        return Response.json({ error: "A Free Shipping code is for everyone (it is shown on the site banner): it can't be tied to one customer." }, { status: 400 });
      }
      Object.assign(updates, { freeShippingAppliesTo: appliesTo, discountValue: 0, scope: "site", applicableCategoryIds: [], applicableProductIds: [] });
      const conflict = await freeShippingConflict({ id, discountType: FREE_SHIPPING, isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : current.isActive !== false });
      if (conflict) return conflict;
    } else {
      delete updates.freeShippingAppliesTo;
      if (wasFreeShip && updates.discountType !== undefined) {
        const v = parseFloat(updates.discountValue);
        if (!(v > 0)) return Response.json({ error: "Discount value must be greater than zero." }, { status: 400 });
        updates.freeShippingAppliesTo = null;
      }
    }

    if (updates.code !== undefined && updates.code.trim().toUpperCase().replace(/\s+/g, "") !== current.code) {
      const clash = await adminDb.collection("promoCodes")
        .where("code", "==", updates.code.trim().toUpperCase().replace(/\s+/g, ""))
        .limit(1)
        .get();
      if (!clash.empty) {
        return Response.json({ error: "Another promo code already uses that code." }, { status: 400 });
      }
    }

    // Changing who the code is for: look the customer up on the server again.
    if (data.customerUid !== undefined) {
      if (data.customerUid) {
        const customer = await resolvePromoCustomer(data.customerUid);
        if (!customer) {
          return Response.json({ error: "That customer account could not be found." }, { status: 400 });
        }
        Object.assign(updates, { customerUid: customer.uid, customerEmail: customer.email, customerName: customer.name });
      } else {
        Object.assign(updates, { customerUid: null, customerEmail: null, customerName: null });
      }
    }

    if (updates.code) {
      updates.code = updates.code.trim().toUpperCase().replace(/\s+/g, "");
    }

    if (updates.discountValue) {
      updates.discountValue = parseFloat(updates.discountValue);
    }
    if (updates.isActive !== undefined) updates.isActive = Boolean(updates.isActive);

    if (updates.minOrderSubtotal !== undefined) {
      updates.minOrderSubtotal = updates.minOrderSubtotal ? parseFloat(updates.minOrderSubtotal) : null;
    }

    if (updates.maxSiteUses !== undefined) {
      updates.maxSiteUses = updates.maxSiteUses ? parseInt(updates.maxSiteUses) : null;
    }

    if (updates.perCustomerLimit !== undefined) {
      updates.perCustomerLimit = updates.perCustomerLimit ? parseInt(updates.perCustomerLimit) : null;
    }

    await promoRef.update(updates);
    if (wasFreeShip || nextType === FREE_SHIPPING) await syncFreeShippingPromo();

    return Response.json({ success: true, message: "Promo code updated successfully" });
  } catch (error) {
    console.error("PUT Admin Promos error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Database not initialized" }, { status: 500 });
    }

    const { id, isActive } = await req.json();

    if (!id) {
      return Response.json({ error: "Promo code ID is required" }, { status: 400 });
    }

    const ref = adminDb.collection("promoCodes").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return Response.json({ error: "Promo code not found" }, { status: 404 });
    }
    const freeShip = isFreeShippingPromo(snap.data());
    if (freeShip) {
      const conflict = await freeShippingConflict({ id, discountType: FREE_SHIPPING, isActive: Boolean(isActive) });
      if (conflict) return conflict;
    }

    await ref.update({
      isActive: Boolean(isActive),
      updatedAt: new Date().toISOString()
    });
    if (freeShip) await syncFreeShippingPromo();

    return Response.json({ success: true });
  } catch (error) {
    console.error("PATCH Admin Promos error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    if (!adminDb) {
      return Response.json({ error: "Database not initialized" }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return Response.json({ error: "Missing promo code ID" }, { status: 400 });
    }

    const ref = adminDb.collection("promoCodes").doc(id);
    const snap = await ref.get();
    await ref.delete();
    if (snap.exists && isFreeShippingPromo(snap.data())) await syncFreeShippingPromo();
    return Response.json({ success: true, message: "Promo code deleted successfully" });
  } catch (error) {
    console.error("DELETE Admin Promos error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
