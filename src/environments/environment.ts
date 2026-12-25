/**
 * Configuration de l'application.
 */
export const environment = {
  firebase: {
    apiKey: 'AIzaSyDVPmtJy8zRg1lzHHOeyHESSv6ddk-UY58',
    authDomain: 'appdoc-9178e.firebaseapp.com',
    projectId: 'appdoc-9178e',
    storageBucket: 'appdoc-9178e.firebasestorage.app',
    messagingSenderId: '328226603129',
    appId: '1:328226603129:web:480b3d98a3e65133d7d4a8',
    measurementId: 'G-47LD3SBW8N',
  },
  brand: {
    title: 'VITRINE',
    subtitle: 'DOCUMENTS & CERTIFICATIONS',
    owner: 'Aliou Badara SANE',
  },
  /** Adresse qui reçoit l'alerte e-mail (Firebase) à chaque nouvelle demande de ticket */
  adminEmail: 'alioubadara774@gmail.com',
  publicUrl: '', // vide = adresse du site en cours (ex. https://xxx.vercel.app)
  /** Taille max d'un PDF (octets) — stocké dans Firestore en morceaux de 900 Ko */
  maxFileSize: 15 * 1024 * 1024,
};
