// Local Firebase Auth Emulation Layer

export const getAuth = () => {
  return {
    currentUser: {
      uid: 'local_admin',
      email: 'souplastic.oficial@gmail.com',
      displayName: 'Administrador Local'
    }
  };
};

export const onAuthStateChanged = (auth: any, callback: any) => {
  // Always trigger immediately with our local admin
  callback({
    uid: 'local_admin',
    email: 'souplastic.oficial@gmail.com',
    displayName: 'Administrador Local'
  });
  return () => {};
};

export const signInWithPopup = async (auth?: any, provider?: any) => {
  return {
    user: {
      uid: 'local_admin',
      email: 'souplastic.oficial@gmail.com',
      displayName: 'Administrador Local'
    }
  };
};

export class GoogleAuthProvider {
  static credentialFromResult() {
    return null;
  }
}

export const signOut = async (auth?: any) => {
  console.log("Mock Sign Out triggered.");
};
