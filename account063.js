// PolyTrack 0.6.3 local account mock.
// The old record server, vps.kodub.com, is offline and blocks cross-origin
// requests. Answer its account and leaderboard calls locally so the game does
// not log a CORS error on every load.
(() => {
  "use strict";
  const Real = window.XMLHttpRequest;
  if (!Real) return;
  const realOpen = Real.prototype.open;
  const realSend = Real.prototype.send;

  const reply = (xhr, obj) => {
    const text = JSON.stringify(obj);
    const values = {
      readyState: 4,
      status: 200,
      statusText: "OK",
      responseText: text,
      response: text,
      responseURL: xhr.__ptUrl,
    };
    for (const key of Object.keys(values)) {
      try {
        Object.defineProperty(xhr, key, { configurable: true, get: () => values[key] });
      } catch {}
    }
    setTimeout(() => {
      try {
        if (typeof xhr.onreadystatechange === "function") xhr.onreadystatechange();
        if (typeof xhr.onload === "function") xhr.onload();
        xhr.dispatchEvent(new Event("load"));
        if (typeof xhr.onloadend === "function") xhr.onloadend();
      } catch {}
    }, 0);
  };

  Real.prototype.open = function (method, url) {
    this.__ptUrl = String(url);
    this.__ptMock = /^https?:\/\/vps\.kodub\.com\/v6\//.test(this.__ptUrl);
    if (this.__ptMock) {
      this.__ptMethod = method;
      return;
    }
    return realOpen.apply(this, arguments);
  };

  Real.prototype.send = function () {
    if (!this.__ptMock) return realSend.apply(this, arguments);
    const url = this.__ptUrl;
    if (/\/user(\?|$)/.test(url)) reply(this, { id: 0, nickname: "Driver", username: "Driver", userToken: "local" });
    else if (/leaderboardUserEntry/.test(url)) reply(this, { userEntry: null });
    else reply(this, { total: 0, entries: [] });
    return undefined;
  };
})();
