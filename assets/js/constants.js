(function () {
  const departments = [
    'B.Sc Computer Science (BSC CS)',
    'Artificial Intelligence & Machine Learning (AI & ML)',
    'B.Com',
    'MBA',
    'Information Technology (IT)',
    'Computer Science & Data Analytics (CSDA)',
    'Catering Science & Hotel Management (CS & HM)',
    'BBA',
    'B.Com Professional Accounting (BCOM PA)',
    'B.Com Information Technology (BCOM IT)',
  ];

  window.SL_DEPARTMENTS = departments;

  window.populateDepartmentSelects = function populateDepartmentSelects() {
    document.querySelectorAll('[data-department-select]').forEach((select) => {
      const current = select.value;
      const placeholder = select.dataset.placeholder || 'Select Department';
      select.innerHTML = `<option value="">${placeholder}</option>` + departments
        .map((department) => `<option value="${department}">${department}</option>`)
        .join('');
      if (departments.includes(current)) select.value = current;
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.populateDepartmentSelects);
  } else {
    window.populateDepartmentSelects();
  }
})();

