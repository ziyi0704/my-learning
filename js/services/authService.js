(function ($) {
  'use strict';

  window.CyberHR = window.CyberHR || {};
  var Config = window.CyberHR.Config;
  var Api = window.CyberHR.ApiClient;

  var LOGIN_PAGE = 'index.html';
  var HOME_PAGES = {
    admin: 'admin.html',
    hr: 'hr.html',
    employee: 'employee.html'
  };

  function sessionKey() { return Config.STORAGE_PREFIX + 'session'; }
  function tokenKey() { return Config.STORAGE_PREFIX + 'token'; }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(sessionKey()));
    } catch (e) {
      return null;
    }
  }

  function getToken() {
    return localStorage.getItem(tokenKey());
  }

  function saveSession(user, token) {
    localStorage.setItem(sessionKey(), JSON.stringify({
      employee_id: user.id,
      emp_code: user.emp_code,
      name: user.name,
      system_role: user.system_role,
      department: user.department,
      role: user.role,
      login_at: new Date().toISOString()
    }));
    localStorage.setItem(tokenKey(), token);
  }

  function clearSession() {
    localStorage.removeItem(sessionKey());
    localStorage.removeItem(tokenKey());
  }

  function mockToken() {
    return 'mock-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function getHomePage(role) {
    return HOME_PAGES[role] || LOGIN_PAGE;
  }

  /**
   * 以工號與密碼登入。成功時寫入 cyberhr_session 與 cyberhr_token，
   * resolve `{ success, message, data: { user, redirect_url } }`。
   */
  function login(empCode, password) {
    var d = $.Deferred();

    window.CyberHR.Service.authenticate(empCode, password).done(function (res) {
      // 真實 API 回傳 { user, token }；mock 回傳員工物件
      var user = res.data.user || res.data;
      var token = res.data.token || mockToken();
      saveSession(user, token);
      d.resolve(Api.success({
        user: getSession(),
        redirect_url: getHomePage(user.system_role)
      }, '登入成功，歡迎回來 ' + user.name));
    }).fail(d.reject);

    return d.promise();
  }

  function logout(skipRedirect) {
    clearSession();
    if (!skipRedirect) {
      window.location.href = LOGIN_PAGE;
    }
  }

  /**
   * 頁面權限守衛：未登入導向首頁；角色不符導向該角色自己的頁面。
   * requiredRole 可為字串或字串陣列。回傳是否允許停留於當前頁面。
   */
  function checkAuth(requiredRole) {
    var session = getSession();

    if (!session || !getToken()) {
      clearSession();
      window.location.replace(LOGIN_PAGE);
      return false;
    }

    var allowed = [].concat(requiredRole || []);
    if (allowed.length && allowed.indexOf(session.system_role) < 0) {
      window.location.replace(getHomePage(session.system_role));
      return false;
    }
    return true;
  }

  window.CyberHR.Auth = {
    login: login,
    logout: logout,
    checkAuth: checkAuth,
    getSession: getSession,
    getToken: getToken,
    isLoggedIn: function () { return !!(getSession() && getToken()); },
    getHomePage: getHomePage
  };
})(jQuery);
