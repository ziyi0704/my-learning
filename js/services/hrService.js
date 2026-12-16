(function ($) {
  'use strict';

  window.CyberHR = window.CyberHR || {};
  var Config = window.CyberHR.Config;
  var Api = window.CyberHR.ApiClient;

  var RESOURCES = {
    employees: 'data/employees.json',
    attendance: 'data/attendance.json',
    leaves: 'data/leaves.json',
    payrolls: 'data/payrolls.json',
    analytics: 'data/analytics.json'
  };
  var ROLES = ['admin', 'hr', 'employee'];
  var EMP_STATUSES = ['active', 'probation', 'resigned'];
  var LEAVE_TYPES = ['annual', 'sick', 'personal'];
  var LOCATIONS = ['office', 'remote'];
  var ATT_STATUSES = ['normal', 'late', 'absent', 'leave'];
  var PAY_FIELDS = ['base_salary', 'meal_allowance', 'overtime_pay', 'bonus',
    'labor_insurance', 'health_insurance', 'leave_deduction'];
  var LATE_THRESHOLD = '09:00:00';
  var DAYS_PER_MONTH = 30;
  var AUDIT_LIMIT = 200;

  var initPromise = null;

  function key(name) {
    return Config.STORAGE_PREFIX + name;
  }

  function read(name) {
    var raw = localStorage.getItem(key(name));
    return raw ? JSON.parse(raw) : null;
  }

  function write(name, value) {
    localStorage.setItem(key(name), JSON.stringify(value));
  }

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function nowTime() {
    var d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function nowIso() {
    var d = new Date();
    var offset = -d.getTimezoneOffset();
    var sign = offset >= 0 ? '+' : '-';
    offset = Math.abs(offset);
    return today() + 'T' + nowTime() + sign + pad(Math.floor(offset / 60)) + ':' + pad(offset % 60);
  }

  function nextId(rows) {
    return rows.reduce(function (max, r) { return Math.max(max, r.id); }, 0) + 1;
  }

  function toNumber(v) {
    return typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  }

  function isNonNegNumber(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0;
  }

  function sanitizeEmployee(e) {
    var copy = $.extend({}, e);
    delete copy.password;
    return copy;
  }

  // 以拋出例外中止 mock 流程，由 exec 轉為 reject
  function Abort(payload) {
    this.payload = payload;
  }

  function abort(message, errors, status) {
    throw new Abort(Api.failure(message, errors, status));
  }

  function validationError(errors) {
    abort('資料驗證失敗', errors, 422);
  }

  function ok(data, message) {
    return Api.success(data, message);
  }

  function parseDate(str) {
    var p = str.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function isDate(str) {
    return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(parseDate(str).getTime());
  }

  function actorCode() {
    var session = window.CyberHR.Auth && window.CyberHR.Auth.getSession();
    return session ? session.emp_code : 'SYSTEM';
  }

  function audit(action, detail) {
    var logs = read('audit_logs') || [];
    logs.unshift({
      id: logs.length ? logs[0].id + 1 : 1,
      actor_emp_code: actorCode(),
      action: action,
      detail: detail,
      created_at: nowIso()
    });
    write('audit_logs', logs.slice(0, AUDIT_LIMIT));
  }

  /**
   * 統一執行入口：USE_MOCK 為 true 時操作 localStorage，否則呼叫真實 API。
   * 一律回傳 $.Deferred().promise()。
   */
  function exec(mockFn, realFn) {
    var d = $.Deferred();

    if (!Config.USE_MOCK) {
      realFn().then(d.resolve, d.reject);
      return d.promise();
    }

    init().done(function () {
      try {
        d.resolve(mockFn());
      } catch (e) {
        if (e instanceof Abort) {
          d.reject(e.payload);
        } else {
          d.reject(Api.failure('系統發生未預期錯誤：' + e.message, null, 500));
        }
      }
    }).fail(d.reject);

    return d.promise();
  }

  /* ---------- 初始化 / 重置 ---------- */

  function init() {
    if (initPromise) {
      return initPromise;
    }
    var d = $.Deferred();
    initPromise = d.promise();

    if (localStorage.getItem(key('initialized')) === '1') {
      d.resolve(Api.success(null, '資料已就緒'));
      return initPromise;
    }

    var names = Object.keys(RESOURCES);
    var requests = names.map(function (name) {
      return $.ajax({ url: RESOURCES[name], method: 'GET', dataType: 'json' });
    });

    $.when.apply($, requests).done(function () {
      var results = requests.length === 1 ? [arguments] : arguments;
      names.forEach(function (name, i) {
        write(name, results[i][0]);
      });
      write('audit_logs', []);
      localStorage.setItem(key('initialized'), '1');
      audit('system.init', '首次載入初始模擬資料');
      d.resolve(Api.success(null, '初始資料載入完成'));
    }).fail(function (jqXHR) {
      initPromise = null;
      d.reject(Api.failure('初始資料載入失敗，請使用 HTTP 伺服器開啟專案', Api.fromXhr(jqXHR).errors, jqXHR && jqXHR.status));
    });

    return initPromise;
  }

  // 僅清除業務資料，保留 token 與 session，管理員不會被登出
  function resetData() {
    var d = $.Deferred();
    Object.keys(RESOURCES).concat(['initialized', 'audit_logs']).forEach(function (name) {
      localStorage.removeItem(key(name));
    });
    initPromise = null;
    init().done(function () {
      audit('system.reset', '管理員重置全站模擬資料');
      d.resolve(Api.success(null, '已重置為初始模擬資料'));
    }).fail(d.reject);
    return d.promise();
  }

  function resetAllData() {
    var d = $.Deferred();
    if (!Config.USE_MOCK) {
      d.reject(Api.failure('僅模擬模式可重置全站資料', null, 403));
      return d.promise();
    }

    var names = Object.keys(RESOURCES);
    var actor = actorCode();
    var requests = names.map(function (name) {
      return $.ajax({ url: RESOURCES[name], method: 'GET', dataType: 'json' });
    });
    $.when.apply($, requests).done(function () {
      var results = requests.length === 1 ? [arguments] : arguments;
      try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) {
          var storageKey = localStorage.key(i);
          if (storageKey.indexOf(Config.STORAGE_PREFIX) === 0) { keys.push(storageKey); }
        }
        keys.forEach(function (storageKey) { localStorage.removeItem(storageKey); });
        names.forEach(function (name, index) { write(name, results[index][0]); });
        write('audit_logs', [{
          id: 1,
          actor_emp_code: actor,
          action: 'system.reset',
          detail: '管理員重置全站模擬資料',
          created_at: nowIso()
        }]);
        localStorage.setItem(key('initialized'), '1');
        initPromise = null;
        d.resolve(Api.success(null, '已重置模擬資料，請重新登入'));
      } catch (e) {
        initPromise = null;
        d.reject(Api.failure('重置資料失敗，CyberHR 資料可能已部分變更，請確認瀏覽器儲存空間：' + e.message, null, 500));
      }
    }).fail(function (xhr) {
      d.reject(Api.failure('初始資料載入失敗，原有資料未變更', Api.fromXhr(xhr).errors, xhr && xhr.status));
    });
    return d.promise();
  }

  /* ---------- 員工 ---------- */

  function validateEmployee(payload, employees, selfId) {
    var errors = {};
    var isCreate = selfId === undefined;

    function required(field, label) {
      if (isCreate || payload[field] !== undefined) {
        if (typeof payload[field] !== 'string' || !payload[field].trim()) {
          errors[field] = [label + '為必填欄位'];
        }
      }
    }

    required('emp_code', '工號');
    required('name', '姓名');
    required('department', '部門');
    required('role', '職稱');
    if (isCreate && !payload.password) {
      errors.password = ['密碼為必填欄位'];
    }
    if (payload.emp_code && employees.some(function (e) {
      return e.emp_code === payload.emp_code && e.id !== selfId;
    })) {
      errors.emp_code = ['此工號已被使用'];
    }
    if (payload.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      errors.email = ['Email 格式不正確'];
    }
    if (payload.system_role !== undefined && ROLES.indexOf(payload.system_role) < 0) {
      errors.system_role = ['權限角色不正確'];
    }
    if (payload.status !== undefined && EMP_STATUSES.indexOf(payload.status) < 0) {
      errors.status = ['員工狀態不正確'];
    }
    if (payload.join_date !== undefined && !isDate(payload.join_date)) {
      errors.join_date = ['到職日期格式需為 YYYY-MM-DD'];
    }
    ['base_salary', 'annual_leave_quota'].forEach(function (f) {
      if (payload[f] !== undefined && !isNonNegNumber(payload[f])) {
        errors[f] = ['必須為大於或等於 0 的數字'];
      }
    });
    if (Object.keys(errors).length) {
      validationError(errors);
    }
  }

  function normalizeEmployeePayload(payload) {
    var p = $.extend({}, payload);
    ['base_salary', 'annual_leave_quota'].forEach(function (f) {
      if (p[f] !== undefined) { p[f] = toNumber(p[f]); }
    });
    if (typeof p.emp_code === 'string') { p.emp_code = p.emp_code.trim().toUpperCase(); }
    return p;
  }

  function findById(rows, id, label) {
    var row = rows.filter(function (r) { return r.id === Number(id); })[0];
    if (!row) {
      abort(label + '不存在', null, 404);
    }
    return row;
  }

  function getEmployees(filters) {
    filters = filters || {};
    return exec(function () {
      var rows = read('employees').filter(function (e) {
        return (!filters.system_role || e.system_role === filters.system_role) &&
          (!filters.status || e.status === filters.status) &&
          (!filters.department || e.department === filters.department);
      }).map(sanitizeEmployee);
      return ok(rows, '員工資料讀取成功');
    }, function () { return Api.laravel('GET', '/employees', filters); });
  }

  function getEmployee(id) {
    return exec(function () {
      return ok(sanitizeEmployee(findById(read('employees'), id, '員工')), '員工資料讀取成功');
    }, function () { return Api.laravel('GET', '/employees/' + id); });
  }

  function createEmployee(payload) {
    return exec(function () {
      var employees = read('employees');
      var p = normalizeEmployeePayload(payload);
      validateEmployee(p, employees);
      var row = $.extend({
        system_role: 'employee',
        status: 'probation',
        join_date: today(),
        email: '',
        base_salary: 0,
        annual_leave_quota: 0
      }, p, { id: nextId(employees), created_at: nowIso() });
      employees.push(row);
      write('employees', employees);
      audit('employee.create', '新增員工 ' + row.emp_code);
      return ok(sanitizeEmployee(row), '員工新增成功');
    }, function () { return Api.laravel('POST', '/employees', payload); });
  }

  function updateEmployee(id, payload) {
    return exec(function () {
      var employees = read('employees');
      var row = findById(employees, id, '員工');
      var p = normalizeEmployeePayload(payload);
      delete p.id;
      delete p.created_at;
      if (p.password === '' || p.password === undefined) { delete p.password; }
      validateEmployee(p, employees, row.id);
      $.extend(row, p);
      write('employees', employees);
      audit('employee.update', '更新員工 ' + row.emp_code);
      return ok(sanitizeEmployee(row), '員工資料更新成功');
    }, function () { return Api.laravel('PUT', '/employees/' + id, payload); });
  }

  function deleteEmployee(id) {
    return exec(function () {
      var employees = read('employees');
      var row = findById(employees, id, '員工');
      var session = window.CyberHR.Auth && window.CyberHR.Auth.getSession();
      if (session && session.employee_id === row.id) {
        abort('無法刪除目前登入的帳號', null, 403);
      }
      write('employees', employees.filter(function (e) { return e.id !== row.id; }));
      // 模擬資料庫 ON DELETE CASCADE
      ['attendance', 'leaves', 'payrolls'].forEach(function (name) {
        write(name, read(name).filter(function (r) { return r.employee_id !== row.id; }));
      });
      audit('employee.delete', '刪除員工 ' + row.emp_code);
      return ok(null, '員工已刪除');
    }, function () { return Api.laravel('DELETE', '/employees/' + id); });
  }

  function resetPassword(id, newPassword) {
    return exec(function () {
      var employees = read('employees');
      var row = findById(employees, id, '員工');
      row.password = newPassword || '123456';
      write('employees', employees);
      audit('employee.reset_password', '重設 ' + row.emp_code + ' 密碼');
      return ok(null, '密碼已重設');
    }, function () { return Api.laravel('POST', '/employees/' + id + '/reset-password', { password: newPassword }); });
  }

  // 僅供 authService 使用，驗證工號密碼
  function authenticate(empCode, password) {
    return exec(function () {
      var code = String(empCode || '').trim().toUpperCase();
      var user = read('employees').filter(function (e) { return e.emp_code === code; })[0];
      if (!code || !password) {
        var errors = {};
        if (!code) { errors.emp_code = ['請輸入工號']; }
        if (!password) { errors.password = ['請輸入密碼']; }
        validationError(errors);
      }
      if (!user || user.password !== password) {
        abort('工號或密碼錯誤', null, 401);
      }
      if (user.status === 'resigned') {
        abort('此帳號已停用，請聯絡管理員', null, 403);
      }
      audit('auth.login', user.emp_code + ' 登入系統');
      return ok(sanitizeEmployee(user), '登入成功');
    }, function () { return Api.laravel('POST', '/auth/login', { emp_code: empCode, password: password }); });
  }

  /* ---------- 出勤 ---------- */

  function validateAttendance(p, employees, partial) {
    var errors = {};
    if (!partial || p.employee_id !== undefined) {
      if (!employees.some(function (e) { return e.id === p.employee_id; })) { errors.employee_id = ['員工不存在']; }
    }
    if ((!partial || p.work_date !== undefined) && !isDate(p.work_date)) { errors.work_date = ['日期格式需為 YYYY-MM-DD']; }
    if ((!partial || p.clock_in !== undefined) && !/^\d{2}:\d{2}:\d{2}$/.test(p.clock_in || '')) { errors.clock_in = ['時間格式需為 HH:mm:ss']; }
    if (p.clock_out != null && !/^\d{2}:\d{2}:\d{2}$/.test(p.clock_out)) { errors.clock_out = ['時間格式需為 HH:mm:ss']; }
    if (p.location !== undefined && LOCATIONS.indexOf(p.location) < 0) { errors.location = ['打卡地點不正確']; }
    if (p.status !== undefined && ATT_STATUSES.indexOf(p.status) < 0) { errors.status = ['出勤狀態不正確']; }
    if (Object.keys(errors).length) { validationError(errors); }
  }

  function getAttendances(filters) {
    filters = filters || {};
    return exec(function () {
      var rows = read('attendance').filter(function (a) {
        return (!filters.employee_id || a.employee_id === Number(filters.employee_id)) &&
          (!filters.work_date || a.work_date === filters.work_date) &&
          (!filters.status || a.status === filters.status) &&
          (!filters.month || a.work_date.indexOf(filters.month) === 0);
      }).sort(function (a, b) {
        return (b.work_date + b.clock_in).localeCompare(a.work_date + a.clock_in);
      });
      return ok(rows, '出勤紀錄讀取成功');
    }, function () { return Api.laravel('GET', '/attendances', filters); });
  }

  function createAttendance(payload) {
    return exec(function () {
      var rows = read('attendance');
      var p = $.extend({ clock_out: null, location: 'office' }, payload);
      p.employee_id = Number(toNumber(p.employee_id));
      validateAttendance(p, read('employees'));
      if (!p.status) { p.status = p.clock_in > LATE_THRESHOLD ? 'late' : 'normal'; }
      var row = $.extend(p, { id: nextId(rows) });
      rows.push(row);
      write('attendance', rows);
      audit('attendance.create', '新增出勤紀錄 #' + row.id);
      return ok(row, '出勤紀錄新增成功');
    }, function () { return Api.laravel('POST', '/attendances', payload); });
  }

  function updateAttendance(id, payload) {
    return exec(function () {
      var rows = read('attendance');
      var row = findById(rows, id, '出勤紀錄');
      var p = $.extend({}, payload);
      delete p.id;
      if (p.employee_id !== undefined) { p.employee_id = Number(p.employee_id); }
      validateAttendance(p, read('employees'), true);
      $.extend(row, p);
      write('attendance', rows);
      audit('attendance.update', '更新出勤紀錄 #' + row.id);
      return ok(row, '出勤紀錄更新成功');
    }, function () { return Api.laravel('PUT', '/attendances/' + id, payload); });
  }

  function deleteAttendance(id) {
    return exec(function () {
      var rows = read('attendance');
      var row = findById(rows, id, '出勤紀錄');
      write('attendance', rows.filter(function (a) { return a.id !== row.id; }));
      audit('attendance.delete', '刪除出勤紀錄 #' + row.id);
      return ok(null, '出勤紀錄已刪除');
    }, function () { return Api.laravel('DELETE', '/attendances/' + id); });
  }

  function clockIn(employeeId, location) {
    return exec(function () {
      var id = Number(employeeId);
      var loc = location || 'office';
      if (LOCATIONS.indexOf(loc) < 0) { validationError({ location: ['打卡地點不正確'] }); }
      var rows = read('attendance');
      var date = today();
      if (rows.some(function (a) { return a.employee_id === id && a.work_date === date; })) {
        abort('今日已完成上班打卡', null, 422);
      }
      var time = nowTime();
      var row = {
        id: nextId(rows),
        employee_id: id,
        work_date: date,
        clock_in: time,
        clock_out: null,
        location: loc,
        status: time > LATE_THRESHOLD ? 'late' : 'normal'
      };
      rows.push(row);
      write('attendance', rows);
      return ok(row, row.status === 'late' ? '上班打卡成功（遲到）' : '上班打卡成功');
    }, function () { return Api.laravel('POST', '/attendances/clock-in', { employee_id: employeeId, location: location }); });
  }

  function clockOut(employeeId) {
    return exec(function () {
      var id = Number(employeeId);
      var rows = read('attendance');
      var row = rows.filter(function (a) { return a.employee_id === id && a.work_date === today(); })[0];
      if (!row) { abort('今日尚未上班打卡', null, 422); }
      if (row.clock_out) { abort('今日已完成下班打卡', null, 422); }
      row.clock_out = nowTime();
      write('attendance', rows);
      return ok(row, '下班打卡成功');
    }, function () { return Api.laravel('POST', '/attendances/clock-out', { employee_id: employeeId }); });
  }

  /* ---------- 請假 ---------- */

  function validateLeave(p, employees, partial) {
    var errors = {};
    if (!partial || p.employee_id !== undefined) {
      if (!employees.some(function (e) { return e.id === p.employee_id; })) { errors.employee_id = ['員工不存在']; }
    }
    if ((!partial || p.leave_type !== undefined) && LEAVE_TYPES.indexOf(p.leave_type) < 0) { errors.leave_type = ['假別不正確']; }
    if ((!partial || p.start_date !== undefined) && !isDate(p.start_date)) { errors.start_date = ['開始日期格式需為 YYYY-MM-DD']; }
    if ((!partial || p.end_date !== undefined) && !isDate(p.end_date)) { errors.end_date = ['結束日期格式需為 YYYY-MM-DD']; }
    if (!errors.start_date && !errors.end_date && p.start_date && p.end_date && p.end_date < p.start_date) {
      errors.end_date = ['結束日期不可早於開始日期'];
    }
    if ((!partial || p.days !== undefined) && !(typeof p.days === 'number' && p.days > 0)) { errors.days = ['請假天數必須大於 0']; }
    if ((!partial || p.reason !== undefined) && (typeof p.reason !== 'string' || !p.reason.trim())) { errors.reason = ['請填寫請假事由']; }
    if (Object.keys(errors).length) { validationError(errors); }
  }

  function getLeaves(filters) {
    filters = filters || {};
    return exec(function () {
      var rows = read('leaves').filter(function (l) {
        return (!filters.employee_id || l.employee_id === Number(filters.employee_id)) &&
          (!filters.approval_status || l.approval_status === filters.approval_status) &&
          (!filters.leave_type || l.leave_type === filters.leave_type);
      }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
      return ok(rows, '假單讀取成功');
    }, function () { return Api.laravel('GET', '/leave-requests', filters); });
  }

  function createLeave(payload) {
    return exec(function () {
      var rows = read('leaves');
      var p = $.extend({}, payload);
      p.employee_id = Number(p.employee_id);
      p.days = toNumber(p.days);
      validateLeave(p, read('employees'));
      var row = {
        id: nextId(rows),
        employee_id: p.employee_id,
        leave_type: p.leave_type,
        start_date: p.start_date,
        end_date: p.end_date,
        days: p.days,
        reason: p.reason.trim(),
        approval_status: 'pending',
        reviewed_by: null,
        created_at: nowIso()
      };
      rows.push(row);
      write('leaves', rows);
      audit('leave.create', '員工 #' + row.employee_id + ' 送出假單 #' + row.id);
      return ok(row, '假單已送出，等待人資簽核');
    }, function () { return Api.laravel('POST', '/leave-requests', payload); });
  }

  function updateLeave(id, payload) {
    return exec(function () {
      var rows = read('leaves');
      var row = findById(rows, id, '假單');
      if (row.approval_status !== 'pending') { abort('假單已簽核，無法修改', null, 403); }
      var p = $.extend({}, payload);
      ['id', 'employee_id', 'approval_status', 'reviewed_by', 'created_at'].forEach(function (f) { delete p[f]; });
      if (p.days !== undefined) { p.days = toNumber(p.days); }
      validateLeave($.extend({}, row, p), read('employees'));
      $.extend(row, p);
      write('leaves', rows);
      audit('leave.update', '更新假單 #' + row.id);
      return ok(row, '假單更新成功');
    }, function () { return Api.laravel('PUT', '/leave-requests/' + id, payload); });
  }

  function deleteLeave(id) {
    return exec(function () {
      var rows = read('leaves');
      var row = findById(rows, id, '假單');
      if (row.approval_status !== 'pending') { abort('假單已簽核，無法刪除', null, 403); }
      write('leaves', rows.filter(function (l) { return l.id !== row.id; }));
      audit('leave.delete', '刪除假單 #' + row.id);
      return ok(null, '假單已刪除');
    }, function () { return Api.laravel('DELETE', '/leave-requests/' + id); });
  }

  // 簽核假單；核准特休時同步扣除員工剩餘特休天數
  function reviewLeave(id, decision, reviewerId) {
    return exec(function () {
      if (['approved', 'rejected'].indexOf(decision) < 0) {
        validationError({ approval_status: ['簽核結果不正確'] });
      }
      var leaves = read('leaves');
      var row = findById(leaves, id, '假單');
      if (row.approval_status !== 'pending') { abort('此假單已簽核', null, 422); }
      if (decision === 'approved' && row.leave_type === 'annual') {
        var employees = read('employees');
        var emp = findById(employees, row.employee_id, '員工');
        if (emp.annual_leave_quota < row.days) {
          abort('員工剩餘特休不足', { days: ['剩餘特休 ' + emp.annual_leave_quota + ' 天，不足以核准 ' + row.days + ' 天'] }, 422);
        }
        emp.annual_leave_quota = Math.round((emp.annual_leave_quota - row.days) * 10) / 10;
        write('employees', employees);
      }
      row.approval_status = decision;
      row.reviewed_by = Number(reviewerId) || null;
      write('leaves', leaves);
      audit('leave.review', '假單 #' + row.id + (decision === 'approved' ? ' 核准' : ' 駁回'));
      return ok(row, decision === 'approved' ? '假單已核准' : '假單已駁回');
    }, function () { return Api.laravel('POST', '/leave-requests/' + id + '/review', { approval_status: decision, reviewed_by: reviewerId }); });
  }

  /* ---------- 薪資 ---------- */

  function recalcPayroll(p) {
    p.gross_pay = p.base_salary + p.meal_allowance + p.overtime_pay + p.bonus;
    p.total_deductions = p.labor_insurance + p.health_insurance + p.leave_deduction;
    p.net_pay = p.gross_pay - p.total_deductions;
    return p;
  }

  function validatePayrollFields(p, partial) {
    var errors = {};
    PAY_FIELDS.forEach(function (f) {
      if ((!partial || p[f] !== undefined) && !isNonNegNumber(p[f])) {
        errors[f] = ['必須為大於或等於 0 的數字'];
      }
    });
    if (Object.keys(errors).length) { validationError(errors); }
  }

  function getPayrolls(filters) {
    filters = filters || {};
    return exec(function () {
      var rows = read('payrolls').filter(function (p) {
        return (!filters.employee_id || p.employee_id === Number(filters.employee_id)) &&
          (!filters.pay_month || p.pay_month === filters.pay_month) &&
          (!filters.payment_status || p.payment_status === filters.payment_status);
      }).sort(function (a, b) { return b.payroll_code.localeCompare(a.payroll_code); });
      return ok(rows, '薪資單讀取成功');
    }, function () { return Api.laravel('GET', '/payrolls', filters); });
  }

  function getPayroll(id) {
    return exec(function () {
      return ok(findById(read('payrolls'), id, '薪資單'), '薪資單讀取成功');
    }, function () { return Api.laravel('GET', '/payrolls/' + id); });
  }

  function createPayroll(payload) {
    return exec(function () {
      var rows = read('payrolls');
      var p = $.extend({ meal_allowance: 3000, overtime_pay: 0, bonus: 0, leave_deduction: 0,
        labor_insurance: 0, health_insurance: 0 }, payload);
      p.employee_id = Number(p.employee_id);
      PAY_FIELDS.forEach(function (f) { if (p[f] !== undefined) { p[f] = toNumber(p[f]); } });
      var emp = read('employees').filter(function (e) { return e.id === p.employee_id; })[0];
      var errors = {};
      if (!emp) { errors.employee_id = ['員工不存在']; }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.pay_month || '')) { errors.pay_month = ['薪資月份格式需為 YYYY-MM']; }
      if (!errors.employee_id && !errors.pay_month && rows.some(function (r) {
        return r.employee_id === p.employee_id && r.pay_month === p.pay_month;
      })) {
        errors.pay_month = ['該員工此月份薪資單已存在'];
      }
      if (Object.keys(errors).length) { validationError(errors); }
      if (p.base_salary === undefined) { p.base_salary = emp.base_salary; }
      validatePayrollFields(p);

      var prefix = 'PAY-' + p.pay_month.replace('-', '') + '-';
      var seq = rows.filter(function (r) { return r.pay_month === p.pay_month; }).length + 1;
      var row = recalcPayroll({
        id: nextId(rows),
        payroll_code: prefix + ('00' + seq).slice(-3),
        employee_id: p.employee_id,
        pay_month: p.pay_month,
        base_salary: p.base_salary,
        meal_allowance: p.meal_allowance,
        overtime_pay: p.overtime_pay,
        bonus: p.bonus,
        labor_insurance: p.labor_insurance,
        health_insurance: p.health_insurance,
        leave_deduction: p.leave_deduction,
        payment_status: 'pending',
        issued_at: null
      });
      rows.push(row);
      write('payrolls', rows);
      audit('payroll.create', '建立薪資單 ' + row.payroll_code);
      return ok(row, '薪資單建立成功');
    }, function () { return Api.laravel('POST', '/payrolls', payload); });
  }

  // 已發放薪資單鎖定，不可再編輯
  function updatePayroll(id, payload) {
    return exec(function () {
      var rows = read('payrolls');
      var row = findById(rows, id, '薪資單');
      if (row.payment_status === 'issued') { abort('薪資單已發放，無法編輯', null, 403); }
      var p = {};
      PAY_FIELDS.forEach(function (f) {
        if (payload[f] !== undefined) { p[f] = toNumber(payload[f]); }
      });
      validatePayrollFields(p, true);
      recalcPayroll($.extend(row, p));
      write('payrolls', rows);
      audit('payroll.update', '調整薪資單 ' + row.payroll_code);
      return ok(row, '薪資單更新成功');
    }, function () { return Api.laravel('PUT', '/payrolls/' + id, payload); });
  }

  function deletePayroll(id) {
    return exec(function () {
      var rows = read('payrolls');
      var row = findById(rows, id, '薪資單');
      if (row.payment_status === 'issued') { abort('薪資單已發放，無法刪除', null, 403); }
      write('payrolls', rows.filter(function (p) { return p.id !== row.id; }));
      audit('payroll.delete', '刪除薪資單 ' + row.payroll_code);
      return ok(null, '薪資單已刪除');
    }, function () { return Api.laravel('DELETE', '/payrolls/' + id); });
  }

  function issuePayrolls(ids) {
    return exec(function () {
      if (!ids || !ids.length) { validationError({ ids: ['請至少選擇一筆薪資單'] }); }
      var wanted = ids.map(Number);
      var rows = read('payrolls');
      var issued = [];
      var issuedAt = nowIso();
      rows.forEach(function (r) {
        if (wanted.indexOf(r.id) >= 0 && r.payment_status === 'pending') {
          r.payment_status = 'issued';
          r.issued_at = issuedAt;
          issued.push(r);
        }
      });
      if (!issued.length) { abort('所選薪資單皆已發放', null, 422); }
      write('payrolls', rows);
      audit('payroll.issue', '批次發放 ' + issued.length + ' 筆薪資單');
      return ok(issued, '已發放 ' + issued.length + ' 筆薪資單');
    }, function () { return Api.laravel('POST', '/payrolls/issue', { ids: ids }); });
  }

  // 計算某員工於指定月份的請假扣薪：事假按日薪全扣、病假扣半薪、特休不扣
  function calcLeaveDeduction(employee, leaves, payMonth) {
    var y = +payMonth.slice(0, 4);
    var m = +payMonth.slice(5, 7);
    var monthStart = new Date(y, m - 1, 1);
    var monthEnd = new Date(y, m, 0);
    var DAY = 86400000;
    var dailyWage = employee.base_salary / DAYS_PER_MONTH;
    var total = 0;

    leaves.forEach(function (l) {
      if (l.employee_id !== employee.id || l.approval_status !== 'approved' || l.leave_type === 'annual') { return; }
      var start = parseDate(l.start_date);
      var end = parseDate(l.end_date);
      var from = Math.max(start, monthStart);
      var to = Math.min(end, monthEnd);
      if (to < from) { return; }
      var overlap = Math.round((to - from) / DAY) + 1;
      var span = Math.round((end - start) / DAY) + 1;
      var daysInMonth = l.days * overlap / span;
      total += dailyWage * daysInMonth * (l.leave_type === 'sick' ? 0.5 : 1);
    });
    return Math.round(total);
  }

  // bonus 視為全勤獎金；同步會覆寫符合條件的待發放薪資單。
  function syncLeaveDeductions(payMonth) {
    return exec(function () {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(payMonth || '')) {
        validationError({ pay_month: ['薪資月份格式需為 YYYY-MM'] });
      }
      var employees = read('employees');
      var leaves = read('leaves');
      var rows = read('payrolls');
      var updated = [];
      var monthStart = payMonth + '-01';
      var monthEnd = payMonth + '-' + pad(new Date(+payMonth.slice(0, 4), +payMonth.slice(5, 7), 0).getDate());

      rows.forEach(function (r) {
        if (r.pay_month !== payMonth || r.payment_status !== 'pending') { return; }
        var emp = employees.filter(function (e) { return e.id === r.employee_id; })[0];
        if (!emp) { abort('薪資單所屬員工不存在，無法同步假勤', null, 422); }
        r.leave_deduction = calcLeaveDeduction(emp, leaves, payMonth);
        if (leaves.some(function (l) {
          return l.employee_id === emp.id && l.approval_status === 'approved' &&
            (l.leave_type === 'sick' || l.leave_type === 'personal') &&
            l.start_date <= monthEnd && l.end_date >= monthStart;
        })) {
          r.bonus = 0;
        }
        recalcPayroll(r);
        updated.push(r);
      });

      write('payrolls', rows);
      audit('payroll.sync_leaves', '同步 ' + payMonth + ' 假勤並試算 ' + updated.length + ' 筆薪資單');
      return ok(updated, '已同步假勤並重算 ' + updated.length + ' 筆待結算薪資單');
    }, function () {
      // Laravel 端須實作相同的扣薪及全勤獎金規則。
      return Api.laravel('POST', '/payrolls/sync-leave-deductions', { pay_month: payMonth });
    });
  }

  /* ---------- 分析 / 稽核 ---------- */

  function getTurnoverRisk() {
    return exec(function () {
      var data = read('analytics');
      return ok(data.risk_predictions.slice().sort(function (a, b) { return b.risk_score - a.risk_score; }), 'AI 離職風險預測讀取成功');
    }, function () { return Api.python('GET', '/analytics/turnover-risk'); });
  }

  function getAuditLogs() {
    return exec(function () {
      return ok(read('audit_logs') || [], '稽核日誌讀取成功');
    }, function () { return Api.laravel('GET', '/audit-logs'); });
  }

  window.CyberHR.Service = {
    init: init,
    resetData: resetData,
    resetAllData: resetAllData,
    getEmployees: getEmployees,
    getEmployee: getEmployee,
    createEmployee: createEmployee,
    updateEmployee: updateEmployee,
    deleteEmployee: deleteEmployee,
    resetPassword: resetPassword,
    authenticate: authenticate,
    getAttendances: getAttendances,
    createAttendance: createAttendance,
    updateAttendance: updateAttendance,
    deleteAttendance: deleteAttendance,
    clockIn: clockIn,
    clockOut: clockOut,
    getLeaves: getLeaves,
    createLeave: createLeave,
    updateLeave: updateLeave,
    deleteLeave: deleteLeave,
    reviewLeave: reviewLeave,
    getPayrolls: getPayrolls,
    getPayroll: getPayroll,
    createPayroll: createPayroll,
    updatePayroll: updatePayroll,
    deletePayroll: deletePayroll,
    issuePayrolls: issuePayrolls,
    syncLeaveDeductions: syncLeaveDeductions,
    getTurnoverRisk: getTurnoverRisk,
    getAuditLogs: getAuditLogs
  };
})(jQuery);
