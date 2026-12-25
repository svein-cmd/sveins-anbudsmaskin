// Settings for Google sign-in and storage. Same Google Cloud project as Svein's Task Manager.
// The client ID is not a secret: it only says which project the sign-in belongs to,
// and Google only accepts it from the web addresses listed in the project.

const CONFIG = {
  GOOGLE_CLIENT_ID: '69247904908-8sdlcpm3gfogjpivcbeahjgfl418b01c.apps.googleusercontent.com',
  // Only gives access to files made with this Google Cloud project, not the rest of your Google Drive.
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  SPREADSHEET_NAME: "Svein's Anbudsmaskin – Data",
};
