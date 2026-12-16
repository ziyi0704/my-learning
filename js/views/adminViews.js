(function () {
  'use strict';

  var CyberHR = window.CyberHR;
  var esc = CyberHR.Utils.escapeHtml;
  var roles = { admin: '管理員', hr: '人資', employee: '一般員工' };
  var actions = {
    'system.init': '初始化資料', 'system.reset': '重置模擬資料', 'auth.login': '登入系統',
    'employee.create': '新增員工', 'employee.update': '更新員工', 'employee.delete': '刪除員工',
    'employee.reset_password': '重設密碼', 'attendance.create': '新增出勤', 'attendance.update': '更新出勤',
    'attendance.delete': '刪除出勤', 'leave.create': '新增假單', 'leave.update': '更新假單',
    'leave.delete': '刪除假單', 'leave.review': '審核假單', 'payroll.create': '建立薪資單',
    'payroll.update': '調整薪資單', 'payroll.delete': '刪除薪資單', 'payroll.issue': '發放薪資',
    'payroll.sync_leaves': '同步假勤'
  };
  function heading(title, description) {
    return '<div class="mb-4"><h1 class="h3 fw-bold">' + esc(title) + '</h1><p class="text-secondary mb-0">' + esc(description) + '</p></div>';
  }
  function table(headers, rows, empty) {
    return '<div class="tech-card table-responsive"><table class="table table-tech align-middle mb-0"><thead><tr>' +
      headers.map(function (header) { return '<th scope="col" class="px-3 py-3">' + esc(header) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td class="text-center text-secondary py-4" colspan="' + headers.length + '">' + esc(empty) + '</td></tr>') + '</tbody></table></div>';
  }
  function dashboard(data) {
    var counts = [['全公司帳號', data.employees.length], ['管理員', 0], ['人資', 0], ['一般員工', 0]];
    data.employees.forEach(function (employee) {
      var index = { admin: 1, hr: 2, employee: 3 }[employee.system_role];
      if (index) { counts[index][1]++; }
    });
    var logs = data.logs.slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }).slice(0, 10);
    return heading('系統總覽', '掌握全公司帳號、角色分佈與近期系統操作') +
      '<div class="row g-3 mb-4">' + counts.map(function (card) {
        return '<div class="col-sm-6 col-xl-3"><div class="tech-card p-4 h-100"><div class="text-secondary">' + esc(card[0]) + '</div><div class="kpi-value font-mono">' + esc(card[1]) + '</div><div class="text-secondary small">帳號</div></div></div>';
      }).join('') + '</div><h2 class="h5 mb-3">近期系統操作稽核日誌</h2>' +
      table(['時間', '操作者工號', '操作', '詳細內容'], logs.map(function (log) {
        return '<tr><td class="px-3 font-mono">' + esc(log.created_at) + '</td><td class="px-3 font-mono">' + esc(log.actor_emp_code) + '</td><td class="px-3">' + esc(actions[log.action] || log.action) + '</td><td class="px-3">' + esc(log.detail) + '</td></tr>';
      }).join(''), '尚無稽核日誌');
  }
  function accounts(data) {
    return heading('帳號與權限管理', '管理所有員工帳號的角色、啟用狀態與登入密碼') +
      table(['工號', '姓名', '部門', '系統角色', '帳號狀態', '操作'], data.employees.map(function (employee) {
        var status = employee.status === 'resigned' ? '停用（離職）' : employee.status === 'probation' ? '啟用（試用）' : employee.status === 'active' ? '啟用（在職）' : employee.status;
        return '<tr><td class="px-3 font-mono">' + esc(employee.emp_code) + '</td><td class="px-3">' + esc(employee.name) + '</td><td class="px-3">' + esc(employee.department) + '</td><td class="px-3">' + esc(roles[employee.system_role] || employee.system_role) + '</td><td class="px-3">' + esc(status) + '</td><td class="px-3 text-nowrap"><button type="button" class="btn btn-outline-neon btn-sm edit-account me-2" data-id="' + esc(employee.id) + '">修改權限與狀態</button><button type="button" class="btn btn-outline-neon btn-sm reset-password" data-id="' + esc(employee.id) + '">重設密碼</button></td></tr>';
      }).join(''), '尚無員工帳號');
  }
  function maintenance() {
    var disabled = !CyberHR.Config.USE_MOCK;
    return heading('系統維護中心', '維護本機模擬資料') +
      '<section class="tech-card p-4"><h2 class="h5">重置全站模擬資料</h2>' +
      '<p class="text-secondary">重新載入初始資料，清除本機所有 CyberHR 資料與稽核紀錄，並登出目前帳號；同網域其他應用的資料不受影響。此操作無法復原。</p>' +
      (disabled ? '<p class="status-warning">目前為 API 模式，無法重置模擬資料。</p>' : '') +
      '<button type="button" id="resetAllData" class="btn btn-outline-danger"' + (disabled ? ' disabled' : '') + '>一鍵重置全站模擬資料</button></section>';
  }
  CyberHR.AdminViews = { dashboard: dashboard, accounts: accounts, maintenance: maintenance };
})();
