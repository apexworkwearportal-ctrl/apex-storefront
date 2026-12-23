"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Eye, EyeOff, KeyRound, RefreshCw, Search, ShieldAlert, ShieldCheck, UserPlus, Users } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Chip, Empty, Input, Label, Note, PageHeader, Pill, Select, Sheet, SkeletonCard, Stat, useConfirm } from "@/components/admin/ui";
import s from "./page.module.css";

const PAGE = 50; // rows shown at a time (search and filters always cover every account)

export default function AdminUserManagementPage() {
  const { user } = useAuth();
  const askConfirm = useConfirm();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const [revealed, setRevealed] = useState(() => new Set()); // UIDs shown in full

  // Create User Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("customer");
  const [creating, setCreating] = useState(false);
  const [areas, setAreas] = useState([]); // limited-access choices, from the server
  const [readOnly, setReadOnly] = useState(false); // localhost: the live accounts can't be changed

  // A role choice is "admin", "customer" or "staff:<area>" (limited access to one admin area).
  const choiceOf = (u) => (u.role === "staff" ? `staff:${u.areas?.[0] || ""}` : u.role === "admin" ? "admin" : "customer");
  const roleBody = (choice) => (choice.startsWith("staff:") ? { role: "staff", areas: [choice.slice(6)] } : { role: choice, areas: [] });
  const choiceLabel = (choice) => (choice === "admin" ? "Administrator (full access)" : choice === "customer" ? "Customer (no admin access)" : `Limited: ${areas.find((a) => `staff:${a.id}` === choice)?.label || "one area"}`);
  const minPassword = (choice) => (choice === "customer" ? 8 : 12);

  // Change Password Modal state
  const [selectedUserForPassword, setSelectedUserForPassword] = useState(null);
  const [changePasswordVal, setChangePasswordVal] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Stable close handlers: <Sheet> re-runs its focus effect when onClose changes,
  // so inline closures would pull focus out of the fields on every keystroke.
  const closeCreate = useCallback(() => setShowCreateModal(false), []);
  const closePassword = useCallback(() => setSelectedUserForPassword(null), []);

  // Toggle Role loading state
  const [updatingRoleUid, setUpdatingRoleUid] = useState(null);

  const fetchUsers = async () => {
    if (!user) return;
    setLoading(true);
    setError("");

    try {
      const idToken = await user.getIdToken();
      const res = await adminFetch("/api/admin/users", {
        headers: { "Authorization": `Bearer ${idToken}` }
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load user database.");

      setUsers(data.users || []);
      setAreas(data.areas || []);
      setReadOnly(data.readOnly === true);
    } catch (err) {
      console.error("Error fetching users:", err);
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [user]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    setSuccess("");

    try {
      const idToken = await user.getIdToken();
      const res = await adminFetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          email: newEmail,
          password: newPassword,
          name: newName,
          ...roleBody(newRole)
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user.");

      setSuccess(`${newEmail} created: ${choiceLabel(newRole)}.`);
      setShowCreateModal(false);
      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setNewRole("customer");
      await fetchUsers();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  // The design asks for a confirm before a new sign-in is created (the form's own checks run first).
  const confirmCreateUser = async (e) => {
    e.preventDefault();
    if (!(await askConfirm({
      title: "Create this account?",
      body: `Create ${newEmail} as "${choiceLabel(newRole)}"? No email is sent: give them the password yourself.`,
      confirmLabel: "Create account",
    }))) return;
    await handleCreateUser(e);
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUserForPassword) return;

    setChangingPassword(true);
    setError("");
    setSuccess("");

    try {
      const idToken = await user.getIdToken();
      const res = await adminFetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          uid: selectedUserForPassword.uid,
          newPassword: changePasswordVal
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to change password.");

      setSuccess(`Password updated successfully for ${selectedUserForPassword.email}!`);
      setSelectedUserForPassword(null);
      setChangePasswordVal("");
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to change password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSetDisabled = async (targetUser, disabled) => {
    if (!(await askConfirm({
      title: disabled ? "Switch off sign-in?" : "Allow sign-in?",
      body: disabled ? `Switch off sign-in for ${targetUser.email}? They are signed out everywhere and can't sign in until you switch it back on.` : `Let ${targetUser.email} sign in again?`,
      confirmLabel: disabled ? "Switch off sign-in" : "Allow sign-in",
      danger: disabled,
    }))) return;
    setUpdatingRoleUid(targetUser.uid);
    setError("");
    setSuccess("");
    try {
      const res = await adminFetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid: targetUser.uid, disabled }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update the account.");
      setSuccess(disabled ? `Sign-in switched off for ${targetUser.email}.` : `${targetUser.email} can sign in again.`);
      await fetchUsers();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err.message || "Failed to update the account.");
    } finally {
      setUpdatingRoleUid(null);
    }
  };

  const handleSetRole = async (targetUser, choice) => {
    if (choice === choiceOf(targetUser)) return;
    const targetRole = choiceLabel(choice);
    if (!(await askConfirm({
      title: "Change access?",
      body: `Change ${targetUser.email} to "${targetRole}"? They will be signed out and need to sign in again.`,
      confirmLabel: "Change access",
    }))) return;
    // A customer's password was chosen under the customer rules: panel access needs a new, stronger one.
    let newPassword;
    if (targetUser.role === "customer" && choice !== "customer") {
      newPassword = window.prompt(`Set a new password for ${targetUser.email} (12 or more characters, with letters and a number). Give it to them yourself.`);
      if (!newPassword) return;
    }

    setUpdatingRoleUid(targetUser.uid);
    setError("");
    setSuccess("");

    try {
      const idToken = await user.getIdToken();
      const res = await adminFetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          uid: targetUser.uid,
          newRole: roleBody(choice).role,
          areas: roleBody(choice).areas,
          ...(newPassword ? { newPassword } : {})
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update user role.");

      setSuccess(`${targetUser.email} is now: ${targetRole}.`);
      await fetchUsers();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to update user role.");
    } finally {
      setUpdatingRoleUid(null);
    }
  };

  // Filtered users
  const filteredUsers = users.filter(u => {
    const matchesSearch = (u.email || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (u.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (u.uid || "").toLowerCase().includes(searchQuery.toLowerCase());

    if (roleFilter === "admin") return matchesSearch && u.role === "admin";
    if (roleFilter === "staff") return matchesSearch && u.role === "staff";
    if (roleFilter === "customer") return matchesSearch && u.role !== "admin" && u.role !== "staff";
    return matchesSearch;
  });

  const totalUsers = users.length;
  const adminCount = users.filter(u => u.role === "admin").length;
  const staffCount = users.filter(u => u.role === "staff").length;
  const customerCount = users.filter(u => u.role !== "admin" && u.role !== "staff").length;

  const visibleUsers = filteredUsers.slice(0, shown);
  const toggleUid = (uid) => setRevealed((prev) => {
    const next = new Set(prev);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    return next;
  });
  const pickFilter = (v) => { setRoleFilter(v); setShown(PAGE); };

  const pwChoice = selectedUserForPassword ? choiceOf(selectedUserForPassword) : "customer";

  return (
    <div className="ax-col" style={{ gap: 18 }}>
      <PageHeader
        title="Users and access"
        subtitle="Store admins, staff and customer accounts: assign roles and update passwords. Staff with limited access only see their own area."
        actions={
          <Button
            variant="primary"
            icon={UserPlus}
            onClick={() => {
              setShowCreateModal(true);
              setError("");
            }}
            disabled={readOnly}
          >
            Add user or admin
          </Button>
        }
      />

      {readOnly && (
        <Note tone="warn">Local test site: this list shows the live accounts, so creating or changing them is switched off here.</Note>
      )}
      {success && <Note tone="ok">{success}</Note>}
      {error && <Note tone="bad">{error}</Note>}

      {/* Metrics */}
      <div className="ax-grid3">
        <Stat className="d1" label="Total accounts" value={totalUsers} foot={staffCount ? `${staffCount} with limited access` : "Every sign-in"} />
        <Stat className="d2" label="Administrators" value={adminCount} foot="Full access" />
        <Stat className="d3" label="Registered customers" value={customerCount} foot="No admin access" />
      </div>

      {/* Filter & search */}
      <div className={`${s.filters} ax-rise d2`}>
        <label className={`ax-field ${s.search}`}>
          <Search size={15} aria-hidden="true" />
          <span className="ax-sr">Search users</span>
          <input
            placeholder="Search by email, name, or UID..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setShown(PAGE); }}
          />
        </label>
        <div className="ax-row" role="group" aria-label="Filter role">
          <Chip on={roleFilter === "all"} count={users.length} onClick={() => pickFilter("all")}>All roles</Chip>
          <Chip on={roleFilter === "admin"} count={adminCount} onClick={() => pickFilter("admin")}>Admins only</Chip>
          <Chip on={roleFilter === "staff"} count={staffCount} onClick={() => pickFilter("staff")}>Limited access</Chip>
          <Chip on={roleFilter === "customer"} count={customerCount} onClick={() => pickFilter("customer")}>Customers only</Chip>
        </div>
        <Button variant="ghost" icon={RefreshCw} onClick={fetchUsers} title="Refresh Users" aria-label="Refresh users" />
      </div>

      {/* Users table */}
      {loading ? (
        <SkeletonCard rows={6} />
      ) : filteredUsers.length === 0 ? (
        <Card><Empty icon={Users} title="No user accounts found matching your query." /></Card>
      ) : (
        <Card className="ax-rise d3">
          <div className="ax-tblwrap">
            <table className="ax-tbl">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Role</th>
                  <th scope="col">User ID</th>
                  <th scope="col">Access</th>
                  <th scope="col" className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map(u => {
                  const isAdmin = u.role === "admin";
                  const isSelf = u.uid === user?.uid;
                  const busy = updatingRoleUid === u.uid;
                  const open = revealed.has(u.uid);

                  return (
                    <tr key={u.uid}>
                      <td>
                        <div className={s.who}>
                          <b>{u.name || u.email?.split("@")[0]}</b>
                          <span>{u.email}</span>
                        </div>
                      </td>

                      <td>
                        <div className={s.badges}>
                          {u.disabled && <Pill tone="cancel">Sign-in off</Pill>}
                          {u.role === "staff" ? (
                            <Pill tone="blanks" dot={false}><ShieldCheck size={12} aria-hidden="true" /> {areas.find((a) => a.id === u.areas?.[0])?.label || "Limited access"}</Pill>
                          ) : isAdmin ? (
                            <Pill tone="acc" dot={false}><ShieldCheck size={12} aria-hidden="true" /> Admin</Pill>
                          ) : (
                            <Pill tone="done" dot={false}>Customer</Pill>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className={s.uid}>
                          <span className="ax-code">{open ? u.uid : "••••••••"}</span>
                          <Button variant="plain" size="sm" icon={open ? EyeOff : Eye} onClick={() => toggleUid(u.uid)} aria-label={open ? `Hide user ID of ${u.email}` : `Show user ID of ${u.email}`} title={open ? "Hide user ID" : "Show user ID"} />
                        </span>
                      </td>

                      <td>
                        <Select
                          className={s.access}
                          aria-label={`Access for ${u.email}`}
                          value={choiceOf(u)}
                          disabled={readOnly || busy || isSelf}
                          title={isSelf ? "You can't change your own access" : "What this account may open"}
                          onChange={(e) => handleSetRole(u, e.target.value)}
                        >
                          <option value="customer">Customer (no admin access)</option>
                          {areas.map((a) => <option key={a.id} value={`staff:${a.id}`}>Limited: {a.label}</option>)}
                          <option value="admin">Administrator (full access)</option>
                        </Select>
                      </td>

                      <td className="r">
                        <div className={s.actions}>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={KeyRound}
                            onClick={() => setSelectedUserForPassword(u)}
                            disabled={readOnly}
                            title="Change User Password"
                          >
                            Password
                          </Button>
                          <Button
                            variant={u.disabled ? "ghost" : "danger"}
                            size="sm"
                            icon={ShieldAlert}
                            loading={busy}
                            onClick={() => handleSetDisabled(u, !u.disabled)}
                            disabled={readOnly || busy || isSelf}
                            title={isSelf ? "You can't switch off your own sign-in" : undefined}
                          >
                            {u.disabled ? "Allow sign-in…" : "Switch off sign-in…"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className={s.foot}>
            <span>Showing {visibleUsers.length} of {filteredUsers.length}. Changing access or switching off sign-in asks you to confirm first.</span>
            {filteredUsers.length > visibleUsers.length && (
              <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, filteredUsers.length - visibleUsers.length)} more</Button>
            )}
          </div>
        </Card>
      )}

      {/* Add user or admin */}
      <Sheet
        open={showCreateModal}
        onClose={closeCreate}
        busy={creating}
        icon={Users}
        title="Add user or admin"
        subtitle="Creates a sign-in for a customer, a staff member or an admin in Firebase Auth and Firestore. No email is sent."
        footer={<>
          <Button variant="ghost" onClick={closeCreate} disabled={creating}>Cancel</Button>
          <Button variant="primary" type="submit" form="ax-create-user" icon={UserPlus} loading={creating}>Create user…</Button>
        </>}
      >
        <form id="ax-create-user" onSubmit={confirmCreateUser} className="ax-col" style={{ gap: 14 }}>
          <div className="ax-grid2">
            <Label label="Full Name">
              <Input placeholder="e.g. John Doe" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            </Label>
            <Label label="Email Address">
              <Input type="email" placeholder="admin@apexworkwear.ca" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            </Label>
          </div>
          <Label label="Account Role" help={newRole.startsWith("staff:") ? areas.find((a) => `staff:${a.id}` === newRole)?.description : undefined}>
            <Select value={newRole} onChange={(e) => setNewRole(e.target.value)} required>
              <option value="customer">Customer (no admin access)</option>
              {areas.map((a) => <option key={a.id} value={`staff:${a.id}`}>Limited: {a.label}</option>)}
              <option value="admin">Administrator (full access)</option>
            </Select>
          </Label>
          <Label label={`Password (at least ${minPassword(newRole)} characters${newRole === "customer" ? "" : ", with a number"})`} help="The Password button on a user opens a box to set a new one later.">
            <Input type="password" autoComplete="new-password" placeholder="••••••••" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={minPassword(newRole)} />
          </Label>
        </form>
      </Sheet>

      {/* Change password */}
      <Sheet
        open={!!selectedUserForPassword}
        onClose={closePassword}
        busy={changingPassword}
        icon={KeyRound}
        width="narrow"
        title="Change User Password"
        subtitle={selectedUserForPassword ? <>Updating password for: <strong>{selectedUserForPassword.email}</strong></> : null}
        footer={<>
          <Button variant="ghost" onClick={closePassword} disabled={changingPassword}>Cancel</Button>
          <Button variant="primary" type="submit" form="ax-change-password" icon={KeyRound} loading={changingPassword}>Update password</Button>
        </>}
      >
        <form id="ax-change-password" onSubmit={handleChangePasswordSubmit} className="ax-col" style={{ gap: 14 }}>
          <Label label={`New Password (at least ${minPassword(pwChoice)} characters${pwChoice === "customer" ? "" : ", with a number"})`}>
            <Input
              type="password"
              placeholder="Enter new password..."
              value={changePasswordVal}
              onChange={(e) => setChangePasswordVal(e.target.value)}
              required
              autoComplete="new-password"
              minLength={minPassword(pwChoice)}
            />
          </Label>
        </form>
      </Sheet>
    </div>
  );
}
