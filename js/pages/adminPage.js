(function ($) {
  'use strict';

  var CyberHR = window.CyberHR;
  var Service = CyberHR.Service;
  var Views = CyberHR.AdminViews;
  var currentView;
  var currentData;
  var renderVersion = 0;
  var selectedAccount;
  var busy = false;

  function notice(message, error) {
    $('#pageNotice').removeClass('d-none alert-danger alert-success').addClass(error ? 'alert-danger' : 'alert-success').text(message);
  }
  function errorMessage(err) {
    var details = [];
    Object.keys((err && err.errors) || {}).forEach(function (field) {
      var value = err.errors[field];
      details = details.concat(Array.isArray(value) ? value : [value]);
    });
    return ((err && err.message) || '操作失敗，請稍後再試') + (details.length ? '：' + details.join('；') : '');
  }
  function resetErrors(form, alert) {
    $(alert).addClass('d-none').text('');
    $(form).find('.is-invalid').removeClass('is-invalid');
    $(form).find('[data-error-for]').text('');
  }
  function showFormError(form, alert, err) {
    $(alert).text(errorMessage(err)).removeClass('d-none');
    Object.keys((err && err.errors) || {}).forEach(function (field) {
      var errors = err.errors[field];
      $(form).find('[name]').filter(function () { return this.name === field; }).addClass('is-invalid');
      $(form).find('[data-error-for]').filter(function () { return $(this).attr('data-error-for') === field; })
        .text(Array.isArray(errors) ? errors.join('、') : errors);
    });
  }
  function render() {
    var view = window.location.hash.slice(1) || 'dashboard';
    if (['dashboard', 'accounts', 'maintenance'].indexOf(view) === -1) { view = 'dashboard'; }
    currentView = view;
    currentData = null;
    var version = ++renderVersion;
    CyberHR.Layout.setActive(view);
    if (view === 'maintenance') {
      $('#adminContent').html(Views.maintenance());
      return;
    }
    $('#adminContent').html('<p class="text-secondary">資料載入中…</p>');
    var request = view === 'dashboard'
      ? $.when(Service.getEmployees(), Service.getAuditLogs()).then(function (employees, logs) {
        return { employees: employees.data, logs: logs.data };
      })
      : Service.getEmployees().then(function (employees) { return { employees: employees.data }; });
    request.done(function (data) {
      if (version !== renderVersion) { return; }
      currentData = data;
      $('#adminContent').html(Views[view](data));
    }).fail(function (err) {
      if (version !== renderVersion) { return; }
      $('#adminContent').empty();
      notice(errorMessage(err), true);
    });
  }
  function findAccount(id) {
    return currentData && currentData.employees.filter(function (employee) {
      return Number(employee.id) === Number(id);
    })[0];
  }
  function isSelf(account) {
    var session = CyberHR.Auth.getSession();
    return session && Number(account.id) === Number(session.employee_id);
  }
  function openAccount(id, password) {
    var account = findAccount(id);
    if (!account) { notice('找不到帳號，請重新整理', true); return; }
    if (!password && (['admin', 'hr', 'employee'].indexOf(account.system_role) === -1 ||
        ['active', 'probation', 'resigned'].indexOf(account.status) === -1)) {
      notice('帳號角色或狀態無法辨識，請確認資料後再修改', true);
      return;
    }
    selectedAccount = account;
    var identity = account.name + '（' + account.emp_code + '）' + (isSelf(account) ? '；修改後需重新登入' : '');
    if (password) {
      $('#passwordForm')[0].reset();
      resetErrors('#passwordForm', '#passwordError');
      $('#passwordIdentity').text(identity);
      bootstrap.Modal.getOrCreateInstance(document.getElementById('passwordModal')).show();
    } else {
      resetErrors('#accountForm', '#accountError');
      $('#accountIdentity').text(identity);
      $('#accountRole').val(account.system_role);
      $('#accountStatus').val(account.status === 'resigned' ? 'disabled' : 'enabled');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('accountModal')).show();
    }
  }

  $(window).on('hashchange', function () { $('#pageNotice').addClass('d-none'); render(); });
  $(document).on('click', '.edit-account', function () { openAccount($(this).attr('data-id'), false); });
  $(document).on('click', '.reset-password', function () { openAccount($(this).attr('data-id'), true); });
  $(document).on('submit', '#accountForm', function (event) {
    event.preventDefault();
    if (busy || !selectedAccount) { return; }
    resetErrors('#accountForm', '#accountError');
    var account = selectedAccount;
    var role = $('#accountRole').val();
    var status = $('#accountStatus').val();
    var errors = {};
    if (['admin', 'hr', 'employee'].indexOf(role) === -1) { errors.system_role = ['請選擇有效角色']; }
    if (['enabled', 'disabled'].indexOf(status) === -1) { errors.status = ['請選擇有效的帳號狀態']; }
    if (Object.keys(errors).length) {
      showFormError('#accountForm', '#accountError', { message: '資料驗證失敗', errors: errors });
      return;
    }
    var enabled = status === 'enabled';
    var payload = {};
    if (role !== account.system_role) { payload.system_role = role; }
    if (enabled !== (account.status !== 'resigned')) { payload.status = enabled ? 'active' : 'resigned'; }
    if (!Object.keys(payload).length) {
      bootstrap.Modal.getOrCreateInstance(document.getElementById('accountModal')).hide();
      notice('帳號資料未變更', false);
      return;
    }
    if (isSelf(account) && !window.confirm('修改目前登入帳號的角色或狀態後將登出，且可能無法再登入管理員後台。確定繼續？')) { return; }
    busy = true;
    $('#accountSubmit').prop('disabled', true);
    Service.updateEmployee(account.id, payload).done(function (res) {
      if (isSelf(account)) { CyberHR.Auth.logout(); return; }
      bootstrap.Modal.getOrCreateInstance(document.getElementById('accountModal')).hide();
      notice(res.message, false);
      if (currentView === 'accounts') { render(); }
    }).fail(function (err) { showFormError('#accountForm', '#accountError', err); })
      .always(function () { busy = false; $('#accountSubmit').prop('disabled', false); });
  });
  $(document).on('submit', '#passwordForm', function (event) {
    event.preventDefault();
    if (busy || !selectedAccount) { return; }
    resetErrors('#passwordForm', '#passwordError');
    var password = $('#newPassword').val();
    if (!password.trim()) {
      showFormError('#passwordForm', '#passwordError', { message: '資料驗證失敗', errors: { password: ['請輸入新密碼'] } });
      return;
    }
    var account = selectedAccount;
    if (isSelf(account) && !window.confirm('重設目前登入帳號的密碼後將登出，確定繼續？')) { return; }
    busy = true;
    $('#passwordSubmit').prop('disabled', true);
    Service.resetPassword(account.id, password).done(function (res) {
      $('#passwordForm')[0].reset();
      if (isSelf(account)) { CyberHR.Auth.logout(); return; }
      bootstrap.Modal.getOrCreateInstance(document.getElementById('passwordModal')).hide();
      notice(res.message, false);
    }).fail(function (err) { showFormError('#passwordForm', '#passwordError', err); })
      .always(function () { busy = false; $('#passwordSubmit').prop('disabled', false); });
  });
  $(document).on('hidden.bs.modal', '#passwordModal', function () { $('#passwordForm')[0].reset(); });
  $(document).on('click', '#resetAllData', function () {
    if (busy || !CyberHR.Config.USE_MOCK) { return; }
    if (!window.confirm('確定重置全部 CyberHR 模擬資料？所有修改及稽核紀錄將被清除，且目前帳號會登出，此操作無法復原。')) { return; }
    busy = true;
    $('#resetAllData').prop('disabled', true);
    Service.resetAllData().done(function () {
      CyberHR.Auth.logout();
    }).fail(function (err) {
      notice(errorMessage(err), true);
    }).always(function () {
      busy = false;
      $('#resetAllData').prop('disabled', false);
    });
  });
  $(function () {
    if (!CyberHR.Auth.checkAuth('admin')) { return; }
    CyberHR.Layout.init();
    render();
  });
})(jQuery);
