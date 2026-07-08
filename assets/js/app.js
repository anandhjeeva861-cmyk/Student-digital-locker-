(function(){
  const isBrowser = typeof window !== 'undefined';
  if(!isBrowser) return;

  import('./firebase-init.js').catch((error) => console.error('Firebase init failed', error));

  window.waitForFirebase = function(callback){
    if(window.firebaseServices){ callback(); return; }
    window.addEventListener('firebase-ready', () => callback(), { once: true });
  };

  const toastContainer = document.createElement('div');
  toastContainer.className = 'toast-container';
  document.body.appendChild(toastContainer);

  window.slToast = function(message, type='info') {
    const el = document.createElement('div');
    el.className = `toast-item ${type}`;
    el.innerHTML = `<div class="fw-semibold">${message}</div>`;
    toastContainer.appendChild(el);
    setTimeout(()=>{ el.remove(); }, 2800);
  };

  window.slSetTheme = function(theme){
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('sl_theme', theme);
  };

  const savedTheme = localStorage.getItem('sl_theme') || 'light';
  window.slSetTheme(savedTheme);

  document.querySelectorAll('[data-theme-toggle]').forEach(btnWrap => {
    const btn = btnWrap.querySelector('button');
    if(btn){
      btn.addEventListener('click', ()=>{
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        window.slSetTheme(next);
        btn.innerHTML = `<i class="fas fa-${next === 'dark' ? 'moon' : 'sun'}"></i>`;
        window.slToast(`Theme switched to ${next} mode`, 'info');
      });
    }
  });

  window.getStudents = function(){
    const seed = [
      { id: 1, name: 'Asha Kumar', reg: 'STU1001', dept: 'Computer Science', cls: 'III-A', studentId: 'SL-001', email: 'asha@college.edu', verified: true },
      { id: 2, name: 'Ravi Shankar', reg: 'STU1002', dept: 'Physics', cls: 'II-B', studentId: 'SL-002', email: 'ravi@college.edu', verified: false }
    ];
    const stored = JSON.parse(localStorage.getItem('sl_students') || 'null');
    return stored || seed;
  };

  window.saveStudents = function(students){
    localStorage.setItem('sl_students', JSON.stringify(students));
  };

  window.getDocs = function(){
    const stored = JSON.parse(localStorage.getItem('sl_docs') || 'null');
    return stored || [];
  };

  window.addDoc = function(doc){
    const docs = getDocs(); docs.push({ id: Date.now(), createdAt: new Date().toISOString(), ...doc });
    localStorage.setItem('sl_docs', JSON.stringify(docs));
  };

  window.deleteDoc = function(id){
    const docs = getDocs().filter(d => d.id !== id);
    localStorage.setItem('sl_docs', JSON.stringify(docs));
  };

  window.getUser = function(){
    return JSON.parse(localStorage.getItem('sl_user') || 'null');
  };

  window.getProfile = function(){
    return JSON.parse(localStorage.getItem('sl_profile') || 'null');
  };

  window.passwordStrength = function(value){
    let score = 0;
    if(value.length >= 8) score++;
    if(/[A-Z]/.test(value)) score++;
    if(/[0-9]/.test(value)) score++;
    if(/[^A-Za-z0-9]/.test(value)) score++;
    return score;
  };

  const setAuthState = function(role){
    localStorage.setItem('sl_authenticated', 'true');
    localStorage.setItem('sl_role', role);
  };

  window.handleLogin = function(formId, role){
    const form = document.getElementById(formId);
    if(!form) return;
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if(!data.email || !data.password){
        slToast('Please enter your email and password', 'error');
        return;
      }
      try {
        if(window.firebaseServices?.loginWithEmailAndPassword){
          await window.firebaseServices.loginWithEmailAndPassword(data.email, data.password, role === 'teacher' ? 'teacher' : 'student');
          slToast('Welcome back', 'success');
          window.location.href = role === 'teacher' ? 'teacher-dashboard.html' : 'student-dashboard.html';
          return;
        }
        const profile = { name: data.email.split('@')[0], email: data.email, role };
        localStorage.setItem('sl_user', JSON.stringify(profile));
        localStorage.setItem('sl_profile', JSON.stringify(profile));
        setAuthState(role);
        slToast('Welcome back', 'success');
        window.location.href = role === 'teacher' ? 'teacher-dashboard.html' : 'student-dashboard.html';
      } catch (error) {
        slToast(error.message || 'Login failed', 'error');
      }
    });
  };

  window.handleRegister = function(formId){
    const form = document.getElementById(formId);
    if(!form) return;
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if(data.password !== data.confirmPassword){ slToast('Passwords do not match', 'error'); return; }
      if(passwordStrength(data.password) < 2){ slToast('Use a stronger password', 'error'); return; }
      try {
        if(window.firebaseServices?.registerStudent){
          await window.firebaseServices.registerStudent({
            email: data.email,
            password: data.password,
            fullName: data.fullName,
            registerNumber: data.registerNumber,
            department: data.department,
            cls: data.cls,
            phone: data.mobile,
            studentId: data.studentId
          });
          slToast('Registration successful. Please wait for verification.', 'success');
          setTimeout(()=>window.location.href = 'student-dashboard.html', 500);
          return;
        }
        const students = getStudents();
        students.push({ id: Date.now(), ...data, verified: false });
        saveStudents(students);
        localStorage.setItem('sl_user', JSON.stringify({ name: data.fullName, email: data.email, role: 'student' }));
        localStorage.setItem('sl_profile', JSON.stringify({ name: data.fullName, email: data.email, reg: data.registerNumber, dept: data.department, cls: data.cls, studentId: data.studentId, mob: data.mobile }));
        localStorage.setItem('sl_authenticated', 'true');
        localStorage.setItem('sl_role', 'student');
        slToast('Registration successful. Please wait for verification.', 'success');
        setTimeout(()=>window.location.href = 'student-dashboard.html', 500);
      } catch (error) {
        slToast(error.message || 'Registration failed', 'error');
      }
    });
  };
})();
