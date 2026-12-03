export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const signInAnonymously = async () => { if (localStorage.getItem("fake-fail")) throw new Error("no"); };
