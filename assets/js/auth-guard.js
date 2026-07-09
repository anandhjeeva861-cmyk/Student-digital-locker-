import { auth } from './firebase-init.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";

const publicPages = ['/index.html', '/student-register.html', '/teacher-login.html', '/'];

const currentPath = window.location.pathname;

onAuthStateChanged(auth, async (user) => {
  if (user) {
    // User is signed in.
    if (publicPages.includes(currentPath)) {
      const role = await window.firebaseServices.getUserRole(user.uid);
      if (role === 'teacher') {
        window.location.href = '/teacher-dashboard.html';
      } else {
        window.location.href = '/student-dashboard.html';
      }
    }
  } else {
    // User is signed out.
    if (!publicPages.includes(currentPath)) {
      // If user is not on a public page, redirect to login
      window.location.href = '/index.html';
    }
  }
});
