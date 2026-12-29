// Which Firebase project this page talks to.
// These are an address, not a password. The database rules and the private invite protect the games.
export const firebaseConfig = {
  apiKey: 'AIzaSyDfZUrJUN0kjMtFsktZM7f0XELIXGgsVDI',
  authDomain: 'ten-dice.firebaseapp.com',
  databaseURL: 'https://ten-dice-default-rtdb.firebaseio.com',
  projectId: 'ten-dice',
  messagingSenderId: '367079799436',
  appId: '1:367079799436:web:8794273d027d33717dd9a9'
};
// The Apps Script that sends "a table is open" alerts. Empty means alerts aren't set up yet, and the switch stays hidden.
export const alertsUrl = 'https://script.google.com/macros/s/AKfycbyRQAdgHN2O-pjn-sC5Wua7ejmnh0shdjydbiCCmJ8kIaoqTyR0pE6RCsKNpI32MCDA/exec';
