(function ($) {
  'use strict';

  window.CyberHR = window.CyberHR || {};
  var CyberHR = window.CyberHR;
  var menus = {
    admin: [
      ['dashboard', '系統總覽', 'fa-gauge'],
      ['accounts', '帳號與權限管理', 'fa-user-shield'],
      ['maintenance', '系統維護中心', 'fa-screwdriver-wrench']
    ],
    hr: [
      ['dashboard', '戰情儀表板', 'fa-chart-line'],
      ['employees', '員工檔案庫', 'fa-address-book'],
      ['attendance', '出勤監控中心', 'fa-clock'],
      ['leaves', '假勤簽核中心', 'fa-calendar-check'],
      ['payrolls', '薪資結算與發放', 'fa-file-invoice-dollar']
    ],
    employee: [
      ['dashboard', '個人工作台', 'fa-gauge'],
      ['attendance', '線上打卡', 'fa-fingerprint'],
      ['leaves', '線上請假申請', 'fa-calendar-plus'],
      ['payrolls', '我的電子薪資單', 'fa-file-invoice-dollar']
    ]
  };
  var roleLabels = { admin: '管理員', hr: '人資', employee: '一般員工' };
  var clockTimer;

  CyberHR.Utils = CyberHR.Utils || {};
  CyberHR.Utils.escapeHtml = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  };
  var esc = CyberHR.Utils.escapeHtml;

  function updateClock() {
    $('#appClock').text(new Date().toLocaleString('zh-TW', { hour12: false }));
  }

  function setActive(view) {
    $('.sidebar-link').removeClass('active').removeAttr('aria-current')
      .filter(function () { return $(this).attr('data-view') === view; })
      .addClass('active').attr('aria-current', 'page');
  }

  function init(systemRole) {
    var session = CyberHR.Auth.getSession();
    var role = systemRole || (session && session.system_role);
    if (!session || !menus[role] || role !== session.system_role) {
      throw new Error('無法建立版面：登入資訊或角色不正確');
    }

    $('#appSidebar').html(
      '<a class="brand-mark fs-4 text-decoration-none mb-4" href="' + esc(CyberHR.Auth.getHomePage(role)) + '"><i class="fa-solid fa-microchip me-2"></i>CyberHR</a>' +
      '<div class="text-secondary small mb-2 px-2">' + esc(roleLabels[role]) + '功能選單</div>' +
      '<nav aria-label="功能選單">' + menus[role].map(function (item) {
        return '<a class="sidebar-link" href="#' + esc(item[0]) + '" data-view="' + esc(item[0]) + '"><i class="fa-solid ' + esc(item[2]) + ' fa-fw" aria-hidden="true"></i>' + esc(item[1]) + '</a>';
      }).join('') + '</nav>'
    );
    $('#appTopbar').html(
      '<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 w-100">' +
      '<span id="appClock" class="font-mono small text-secondary"></span>' +
      '<div class="d-flex flex-wrap align-items-center gap-2">' +
      '<span>' + esc(session.name) + '</span><span class="font-mono text-secondary small">' + esc(session.emp_code) + '</span>' +
      '<span class="badge text-bg-dark border border-info-subtle">' + esc(roleLabels[role]) + '</span>' +
      '<button type="button" class="btn btn-outline-neon btn-sm" id="appLogout"><i class="fa-solid fa-right-from-bracket me-1"></i>登出</button></div></div>'
    );
    updateClock();
    clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 1000);
  }

  $(document).on('click', '#appLogout', function () { CyberHR.Auth.logout(); });
  CyberHR.Layout = { init: init, setActive: setActive };
})(jQuery);
