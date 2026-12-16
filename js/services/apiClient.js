(function ($) {
  'use strict';

  window.CyberHR = window.CyberHR || {};
  var Config = window.CyberHR.Config;

  function tokenKey() {
    return Config.STORAGE_PREFIX + 'token';
  }

  // 所有 $.ajax 自動帶入 Bearer Token（每次請求即時讀取，登入後立即生效）
  $.ajaxSetup({
    cache: false,
    beforeSend: function (jqXHR) {
      var token = localStorage.getItem(tokenKey());
      jqXHR.setRequestHeader('Accept', 'application/json');
      if (token) {
        jqXHR.setRequestHeader('Authorization', 'Bearer ' + token);
      }
    }
  });

  function success(data, message) {
    return {
      success: true,
      message: message || '操作成功',
      data: data === undefined ? null : data,
      errors: null
    };
  }

  function failure(message, errors, status) {
    return {
      success: false,
      message: message || '操作失敗',
      data: null,
      errors: errors || null,
      status: status || 400
    };
  }

  // 將 jqXHR 錯誤轉為統一格式，支援 Laravel 422 `{ message, errors: { field: [...] } }`
  function fromXhr(jqXHR) {
    var body = jqXHR && jqXHR.responseJSON;
    var status = (jqXHR && jqXHR.status) || 0;
    var message;

    if (status === 0) {
      message = '無法連線至伺服器，請確認網路或 API 位址（本機請使用 HTTP 伺服器開啟）';
    } else if (status === 401) {
      message = (body && body.message) || '登入已失效，請重新登入';
    } else if (status === 403) {
      message = (body && body.message) || '您沒有執行此操作的權限';
    } else if (status === 422) {
      message = (body && body.message) || '資料驗證失敗';
    } else {
      message = (body && body.message) || '伺服器發生錯誤（' + status + '）';
    }
    return failure(message, body && body.errors, status);
  }

  function normalizeResponse(res) {
    if (res && typeof res === 'object' && typeof res.success === 'boolean') {
      return {
        success: res.success,
        message: res.message || (res.success ? '操作成功' : '操作失敗'),
        data: res.data === undefined ? null : res.data,
        errors: res.errors || null
      };
    }
    return success(res);
  }

  function handleUnauthorized(result) {
    if (result.status === 401 && window.CyberHR.Auth && window.CyberHR.Auth.getToken()) {
      window.CyberHR.Auth.logout();
    }
  }

  function request(method, url, data) {
    var d = $.Deferred();
    var options = { url: url, method: method, dataType: 'json' };

    if (data !== undefined && data !== null) {
      if (method === 'GET') {
        options.data = data;
      } else {
        options.data = JSON.stringify(data);
        options.contentType = 'application/json; charset=UTF-8';
      }
    }

    $.ajax(options)
      .done(function (res) {
        var result = normalizeResponse(res);
        if (result.success) {
          d.resolve(result);
        } else {
          d.reject(failure(result.message, result.errors, 400));
        }
      })
      .fail(function (jqXHR) {
        var result = fromXhr(jqXHR);
        handleUnauthorized(result);
        d.reject(result);
      });

    return d.promise();
  }

  window.CyberHR.ApiClient = {
    success: success,
    failure: failure,
    fromXhr: fromXhr,
    request: request,
    laravel: function (method, path, data) {
      return request(method, Config.LARAVEL_API_URL + path, data);
    },
    python: function (method, path, data) {
      return request(method, Config.PYTHON_API_URL + path, data);
    }
  };
})(jQuery);
