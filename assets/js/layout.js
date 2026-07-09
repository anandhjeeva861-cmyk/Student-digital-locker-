(function(){
  const isBrowser = typeof window !== 'undefined';
  if(!isBrowser) return;

  function getRole(){ return localStorage.getItem('sl_role') || 'student'; }
  function getUserName(){
    const user = JSON.parse(localStorage.getItem('sl_user') || '{}');
    return user.name || (getRole() === 'teacher' ? 'Teacher' : 'Student');
  }

  const shell = document.createElement('div');
  shell.className = 'app-shell';
  document.body.prepend(shell);

  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.innerHTML = `
    <div class="brand">
      <div class="sl-icon-circle" style="background: rgba(255,255,255,0.16); color: white; width:46px; height:46px; border-radius:14px;"><i class="fas fa-shield-halved"></i></div>
      <div>
        <strong>Student Digital Locker</strong>
        <small>Secure campus portal</small>
      </div>
    </div>
    <nav class="nav-list">
      <a class="nav-link ${getRole()==='teacher'?'':'active'}" href="${getRole()==='teacher'?'teacher-dashboard.html':'student-dashboard.html'}"><i class="fas fa-gauge-high"></i> Dashboard</a>
      ${getRole() === 'teacher' ? `<a class="nav-link" href="add-student.html"><i class="fas fa-user-plus"></i> Add Student</a><a class="nav-link" href="search-student.html"><i class="fas fa-magnifying-glass"></i> Search Students</a><a class="nav-link" href="verify-student.html"><i class="fas fa-user-check"></i> Verify Students</a>` : `<a class="nav-link" href="personal-documents.html"><i class="fas fa-id-card"></i> Personal Docs</a><a class="nav-link" href="online-certificates.html"><i class="fas fa-cloud"></i> Online Certificates</a><a class="nav-link" href="offline-certificates.html"><i class="fas fa-folder-open"></i> Offline Certificates</a><a class="nav-link" href="academic-certificates.html"><i class="fas fa-graduation-cap"></i> Academic Certificates</a>`}
      <a class="nav-link" href="profile.html"><i class="fas fa-user"></i> Profile</a>
      <a class="nav-link" href="notifications.html"><i class="fas fa-bell"></i> Notifications</a>
      <a class="nav-link" href="settings.html"><i class="fas fa-gear"></i> Settings</a>
      <a id="logoutBtn" class="nav-link" href="#"><i class="fas fa-right-from-bracket"></i> Logout</a>
    </nav>
  `;

  const main = document.createElement('main');
  main.className = 'main-panel';
  const currentBody = document.body;
  const children = Array.from(currentBody.childNodes).filter(node => node.nodeType === 1 && !node.classList?.contains('app-shell'));
  children.forEach(node => main.appendChild(node));
  shell.appendChild(sidebar);
  shell.appendChild(main);

  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  topbar.innerHTML = `
    <div>
      <div class="fw-semibold">${document.title}</div>
      <div class="text-muted small">Welcome back, ${getUserName()}</div>
    </div>
    <div class="d-flex align-items-center gap-2">
      <div class="user-pill"><i class="fas fa-user-circle"></i> ${getUserName()}</div>
      <div class="theme-toggle-auth" data-theme-toggle><button type="button" class="theme-btn" aria-label="Toggle theme"><i class="fas fa-moon"></i></button></div>
    </div>
  `;
  main.insertBefore(topbar, main.firstChild);

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      if (window.firebaseServices?.logout) {
        await window.firebaseServices.logout();
      }
      window.location.href = 'index.html';
    });
  }
})();
