(function(){
  const isBrowser = typeof window !== 'undefined';
  if(!isBrowser) return;

  const toastContainer = document.createElement('div');
  toastContainer.className = 'toast-container';
  document.body.appendChild(toastContainer);

  window.slToast = function(message, type='info') {
    const el = document.createElement('div');
    el.className = `toast-item ${type}`;
    const messageEl = document.createElement('div');
    messageEl.className = 'fw-semibold';
    messageEl.textContent = message;
    el.appendChild(messageEl);
    toastContainer.appendChild(el);
    setTimeout(()=>{ el.remove(); }, 2800);
  };

  window.escapeHtml = function(value = '') {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[char]));
  };

  window.isEmail = window.isEmail || function(value = '') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
  };

  window.validateDocumentFile = function(file, options = {}) {
    const {
      maxSizeBytes = 750 * 1024,
      allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'],
    } = options;

    if (!file) return 'Please select a file.';
    if (!allowedTypes.includes(file.type)) {
      return 'Only PDF, JPG, JPEG, and PNG files are allowed.';
    }
    if (file.size > maxSizeBytes) {
      return `File size must be ${Math.round(maxSizeBytes / 1024)} KB or smaller.`;
    }
    return '';
  };

  window.slSetTheme = function(theme){
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('sl_theme', theme);
    document.querySelectorAll('[data-theme-toggle] button').forEach((btn) => {
      btn.innerHTML = `<i class="fas fa-${theme === 'dark' ? 'sun' : 'moon'}"></i>`;
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  };

  const savedTheme = localStorage.getItem('sl_theme') || 'light';
  window.slSetTheme(savedTheme);

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-theme-toggle] button');
    if (!button) return;
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    window.slSetTheme(next);
    window.slToast(`Theme switched to ${next} mode`, 'info');
  });

  window.getStudents = function(){
    const seed = [
      { id: 1, uid: 'local-1', name: 'Asha Kumar', fullName: 'Asha Kumar', reg: 'STU1001', registerNumber: 'STU1001', dept: 'B.Sc Computer Science (BSC CS)', department: 'B.Sc Computer Science (BSC CS)', cls: 'III-A', studentId: 'SL-001', email: 'asha@college.edu' },
      { id: 2, uid: 'local-2', name: 'Ravi Shankar', fullName: 'Ravi Shankar', reg: 'STU1002', registerNumber: 'STU1002', dept: 'Information Technology (IT)', department: 'Information Technology (IT)', cls: 'II-B', studentId: 'SL-002', email: 'ravi@college.edu' }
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

  const setAuthState = function(role, profile = {}){
    localStorage.setItem('sl_authenticated', 'true');
    localStorage.setItem('sl_role', role);
    localStorage.setItem('sl_user', JSON.stringify({
      uid: profile.uid || '',
      name: profile.fullName || profile.name || profile.email?.split('@')[0] || (role === 'teacher' ? 'Teacher' : 'Student'),
      email: profile.email || '',
      role
    }));
    localStorage.setItem('sl_profile', JSON.stringify(profile));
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
          const loginRole = role === 'teacher' ? 'teacher' : 'student';
          const user = await window.firebaseServices.loginWithEmailAndPassword(data.email, data.password, loginRole);
          const profile = await window.firebaseServices.getUserProfile(user.uid, loginRole);
          setAuthState(loginRole, { uid: user.uid, ...(profile || { email: data.email, role: loginRole }) });
          slToast('Welcome back', 'success');
          window.location.href = role === 'teacher' ? 'teacher-dashboard.html' : 'student-dashboard.html';
          return;
        }
        const profile = { name: data.email.split('@')[0], email: data.email, role };
        localStorage.setItem('sl_user', JSON.stringify(profile));
        localStorage.setItem('sl_profile', JSON.stringify(profile));
        setAuthState(role, profile);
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
            department: data.department,
            cls: data.cls,
            mobile: data.mobile
          });
          localStorage.setItem('sl_role', 'student');
          slToast('Registration successful. Please wait for verification.', 'success');
          setTimeout(()=>window.location.href = 'index.html', 500);
          return;
        }
        const students = getStudents();
        const generatedStudentId = `STU-${Date.now()}`;
        students.push({ id: Date.now(), name: data.fullName, reg: generatedStudentId, registerNumber: generatedStudentId, dept: data.department, studentId: generatedStudentId, ...data });
        saveStudents(students);
        localStorage.setItem('sl_user', JSON.stringify({ name: data.fullName, email: data.email, role: 'student' }));
        localStorage.setItem('sl_profile', JSON.stringify({ name: data.fullName, email: data.email, reg: generatedStudentId, registerNumber: generatedStudentId, dept: data.department, cls: data.cls, studentId: generatedStudentId, mob: data.mobile }));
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
