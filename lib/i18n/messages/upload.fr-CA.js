// upload strings (fr-CA, Quebec French), owned by WP7 (artwork uploads). See lib/i18n/README.md.
// Same keys and {vars} as upload.en.js. "téléverser" (OQLF) for upload; "courriel" for email.
const messages = {
  progress: {
    uploading: "Téléversement… {percent}%",
    verifying: "Vérification du fichier…",
    done: "Téléversé ✓",
    dismiss: "Fermer",
    label: "Progression du téléversement",
  },
  errors: {
    tooBig: "Ce fichier est trop volumineux (plus de 500 Mo). Veuillez l'envoyer par courriel à {email} en mentionnant votre commande.",
    svgTooBig: "Ce fichier SVG est trop volumineux (plus de 20 Mo). Veuillez l'envoyer en format PDF, ou par courriel à {email}.",
    unsafeSvg: "Nous ne pouvons pas accepter ce fichier SVG : il contient des scripts, des liens ou d'autres éléments non permis. Veuillez l'exporter de nouveau en SVG simple (ou en PDF), ou l'envoyer par courriel à {email}.",
    unsafePdf: "Nous ne pouvons pas accepter ce PDF : il contient des scripts, des pièces jointes ou des actions non permis. Veuillez l'exporter de nouveau en PDF d'impression standard, ou l'envoyer par courriel à {email}.",
    encryptedPdf: "Ce PDF est protégé par un mot de passe ou chiffré, alors nous ne pouvons pas le vérifier. Veuillez l'enregistrer sans protection, ou l'envoyer par courriel à {email}.",
    wrongType: "Veuillez téléverser un fichier PDF, PNG, JPG ou SVG.",
    empty: "Ce fichier est vide. Veuillez choisir le fichier de nouveau.",
    noFile: "Veuillez choisir un fichier à téléverser.",
    cancelled: "Téléversement annulé.",
    expired: "Ce téléversement a expiré. Veuillez téléverser le fichier de nouveau.",
    incomplete: "Le fichier n'est pas arrivé au complet. Veuillez réessayer, ou l'envoyer par courriel à {email}.",
    rateLimited: "Trop de téléversements à partir de cette connexion. Veuillez patienter quelques minutes, ou envoyer le fichier par courriel à {email}.",
    tooManyRequests: "Trop de demandes. Veuillez patienter quelques minutes.",
    notSetUp: "Le téléversement n'est pas encore configuré. Veuillez envoyer votre fichier par courriel à {email}.",
    adminOnly: "Connectez-vous en tant qu'administrateur pour téléverser des fichiers de commande.",
    missingDetails: "Il manque des renseignements sur le fichier.",
    notFound: "Fichier introuvable.",
    fileOpenFailed: "Le fichier n'a pas pu être ouvert. Veuillez réessayer.",
    failed: "Le téléversement a échoué. Veuillez réessayer, ou envoyer le fichier par courriel à {email}.",
    fileExpired: "Votre fichier téléversé pour {product} a expiré. Veuillez le téléverser de nouveau.",
    fileExpiredGeneric: "Votre fichier téléversé pour un article de votre panier a expiré. Veuillez le téléverser de nouveau.",
  },
};

export default messages;
