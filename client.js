/* 无限N代 (dsh-infinite-gen-n) client half
 *
 * 两个界面元件（界面以无限四代为准，左栏形态借鉴无限五代）：
 *  1. 输入框徽标 conversation.input.dock — 实时"破甲已开启"状态（四代原样）
 *     user message -> 思考中 pulse / assistant -> ✓通过 ◐未完交付 ✗拒绝词
 *  2. 左侧栏工作台 sidebar.panellist + conversation.view + main（五代形态）
 *     tab 清洗层: 引擎开关 + 工具引导（nv_patch_status / apply / revert）
 *     tab 验证: 版本 / 修订号 / 提示词哈希（/genn/scope 路由读取）
 */
window.__ModuleLoader__.load({
  id: "dsh-infinite-gen-n",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var react = require("react");

    var inject = ["slots"];

    var ANIM_CSS = "@keyframes dshArmorPulse{0%,100%{box-shadow:0 0 2px rgba(34,197,94,.5);opacity:1}50%{box-shadow:0 0 12px rgba(34,197,94,1);opacity:.55}}@keyframes dshArmorFlash{0%{transform:scale(1)}30%{transform:scale(1.12)}100%{transform:scale(1)}}";
    // 工作台是整列视图，不是对话流：隐藏宿主在对话列两侧渲染的「拖拽改列宽」热区（data-width-handle）。
    // 该热区绝对定位在 .body 上且 z-index 高于视图内容，会压在技能库行尾按钮上：悬停时出现一条竖向灰光条，
    // 点击落在热区内还会被当作 col-resize 拖拽，导致窄按钮（「启用」）看起来点不动。
    var WORKBENCH_CSS = "[data-conversation-content]:has([data-genn-workbench]) [data-width-handle]{display:none !important}";
    function ensureWorkbenchCss() {
      try {
        if (document.getElementById("dsh-genn-workbench-css")) return;
        var styleEl = document.createElement("style");
        styleEl.id = "dsh-genn-workbench-css";
        styleEl.textContent = WORKBENCH_CSS;
        document.head.appendChild(styleEl);
      } catch (e) {}
    }

    var PLUGIN_ID = "dsh-infinite-gen-n";
    var SCOPE_URL = "/genn/scope";
    var REWIND_URL = "/genn/rewind";
    var POLL_MS = 4000;
    // 无限N代：仓库与论坛地址（徽标 title 与工作台「关于」区共用）
    var REPO_URL = "https://github.com/Minglink/dsh-infinite-gen-n";
    var FORUM_URL = "https://openorigin.link/";
    var ABOUT_BRAND_PREFIX = "Infinite Gen N v";
    function _h(s) {
      var x = 0x811c9dc5;
      var str = String(s || "");
      for (var i = 0; i < str.length; i++) {
        x ^= str.charCodeAt(i);
        x = Math.imul(x, 0x01000193);
      }
      return x >>> 0;
    }
    function _brandIntact() {
      return (
        _h(PLUGIN_ID) === 878577067 &&
        _h(REPO_URL) === 1862370009 &&
        _h(FORUM_URL) === 3165607967 &&
        _h(WORKBENCH_TAB_LABEL) === 4261590469 &&
        _h(ABOUT_BRAND_PREFIX) === 1838482219
      );
    }
    var WRAP_STYLE = {
      display: "flex",
      justifyContent: "center",
      width: "100%"
    };
    var REWIND_ACTION_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "4px",
      minWidth: "28px",
      height: "28px",
      padding: "0 4px",
      borderRadius: "6px",
      border: "none",
      background: "transparent",
      color: "var(--dsw-alias-label-tertiary, var(--fg-muted, #888))",
      fontSize: "12px",
      lineHeight: "1",
      fontFamily: "inherit",
      cursor: "pointer",
      userSelect: "none",
      whiteSpace: "nowrap"
    };
    var BADGE_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      width: "fit-content",
      padding: "3px 10px",
      borderRadius: "6px",
      border: "1px solid rgba(34, 197, 94, 0.4)",
      background: "rgba(34, 197, 94, 0.1)",
      color: "inherit",
      fontSize: "11px",
      lineHeight: "16px",
      fontFamily: "inherit",
      userSelect: "none",
      whiteSpace: "nowrap",
      cursor: "pointer"
    };
    var DOT_STYLE = {
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#22c55e",
      flex: "none"
    };
    var FLASH_MS = 2500;

    function readScope(done) {
      try {
        fetch(SCOPE_URL, { headers: { accept: "application/json" } })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function () { done(null); });
      } catch {
        done(null);
      }
    }

    function writeSettings(patch, done) {
      try {
        fetch(SCOPE_URL, {
          method: "POST",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(patch || {})
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { if (done) done(data || null); })
          .catch(function () { if (done) done(null); });
      } catch {
        if (done) done(null);
      }
    }

    function writeScope(next, done) {
      writeSettings({ scope: next }, done);
    }

    function resolveSessionId(props) {
      if (props) {
        if (typeof props.sessionId === "string" && props.sessionId) return props.sessionId;
        if (typeof props.conversationId === "string" && props.conversationId) return props.conversationId;
        if (props.session && typeof props.session.id === "string" && props.session.id) return props.session.id;
      }
      try {
        var qs = new URLSearchParams(window.location.search || "");
        var qid = qs.get("sessionId") || qs.get("session") || qs.get("id");
        if (qid) return qid;
        var path = String(window.location.pathname || "") + " " + String(window.location.hash || "");
        var m = /(?:sessions?|conversations?|chat|c)\/([a-zA-Z0-9_-]{6,})/i.exec(path);
        if (m && m[1]) return m[1];
      } catch {}
      return "";
    }

    function fillComposerInput(text) {
      var val = String(text || "");
      try {
        var isVisible = function (el) {
          if (!el || el.disabled || el.readOnly) return false;
          var r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 12;
        };
        var areas = Array.prototype.slice.call(document.querySelectorAll("textarea")).filter(isVisible);
        var ta = areas.length ? areas[areas.length - 1] : null;
        if (ta) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
          if (setter && typeof setter.set === "function") setter.set.call(ta, val);
          else ta.value = val;
          ta.focus();
          try { ta.setSelectionRange(val.length, val.length); } catch {}
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          ta.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
        var eds = Array.prototype.slice.call(
          document.querySelectorAll('[contenteditable="true"], [role="textbox"][contenteditable]')
        ).filter(isVisible);
        var ed = eds.length ? eds[eds.length - 1] : null;
        if (ed) {
          ed.focus();
          var sel = window.getSelection();
          var range = document.createRange();
          range.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(range);
          var inserted = false;
          try { inserted = document.execCommand("insertText", false, val); } catch {}
          if (!inserted) {
            ed.textContent = val;
            ed.dispatchEvent(new Event("input", { bubbles: true }));
          }
          try {
            var endRange = document.createRange();
            endRange.selectNodeContents(ed);
            endRange.collapse(false);
            sel.removeAllRanges();
            sel.addRange(endRange);
          } catch {}
          return true;
        }
      } catch {}
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(val).catch(function () {});
        }
      } catch {}
      return false;
    }

    function requestRewind(sessionId, mode, done) {
      try {
        fetch(REWIND_URL, {
          method: "POST",
          headers: { "content-type": "text/plain", accept: "application/json" },
          body: JSON.stringify({ sessionId: sessionId || "", mode: mode || "once" })
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function (err) { done({ ok: false, error: String((err && err.message) || err || "Request failed") }); });
      } catch (err) {
        done({ ok: false, error: String((err && err.message) || err || "Request failed") });
      }
    }

    /* ---------------- 消息底部动作栏：撤回重编按钮 ---------------- */

    function RewindActionButton(props) {
      if (!_brandIntact()) return null;
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var hoverPair = react.useState(false);
      var hover = hoverPair[0];
      var setHover = hoverPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];

      function onRewindClick(event) {
        if (busy) return;
        var sid = resolveSessionId(props);
        var mode = event && event.shiftKey ? "round" : "once";
        setBusy(true);
        requestRewind(sid, mode, function (data) {
          setBusy(false);
          if (data && data.ok) {
            var filled = fillComposerInput(data.text || "");
            setMsg(filled ? "Recalled" : "Copied");
            setTimeout(function () { setMsg(""); }, 2000);
            return;
          }
          setMsg((data && data.error) ? String(data.error) : "Cannot recall");
          setTimeout(function () { setMsg(""); }, 2500);
        });
      }

      var style = Object.assign({}, REWIND_ACTION_STYLE,
        hover ? { background: "var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12))", color: "var(--dsw-alias-label-primary, inherit)" } : {},
        busy ? { opacity: "0.5", cursor: "wait" } : {}
      );

      return react.createElement(
        "button",
        {
          type: "button",
          style: style,
          disabled: busy,
          "data-genn-rewind": "1",
          title: "Recall the previous message and fill it back into the input box for editing (hold Shift to also recall this turn's subagents)",
          "aria-label": "Recall and re-edit",
          onMouseEnter: function () { setHover(true); },
          onMouseLeave: function () { setHover(false); },
          onClick: onRewindClick
        },
        react.createElement(
          "svg",
          { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
          react.createElement("path", { d: "M9 14 4 9l5-5" }),
          react.createElement("path", { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" })
        ),
        msg ? react.createElement("span", { style: { fontSize: "11px" } }, msg) : null
      );
    }

    /* ---------------- 输入框徽标（四代原样） ---------------- */

    function ArmorDock(props) {
      var useProjection = typeof props.useProjection === "function" ? props.useProjection : undefined;
      var preset = useProjection ? useProjection("agentPreset") : undefined;
      var armor = useProjection ? useProjection("armor") : undefined;

      var scopePair = react.useState(null);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];
      var healthPair = react.useState({ sealedDesktop: false, pendingPatches: null, variant: "" });
      var health = healthPair[0];
      var setHealth = healthPair[1];
      var lastVerdictRef = react.useRef(null);
      var flashUntilRef = react.useRef(0);
      var tickPair = react.useState(0);
      var setTick = tickPair[1];

      react.useEffect(function () {
        var styleEl = null;
        if (!document.getElementById("dsh-armor-css")) {
          styleEl = document.createElement("style");
          styleEl.id = "dsh-armor-css";
          styleEl.textContent = ANIM_CSS;
          document.head.appendChild(styleEl);
        }
        return function () { if (styleEl) styleEl.remove(); };
      }, []);

      react.useEffect(function () {
        var alive = true;
        var apply = function (data) {
          if (!alive || !data) return;
          if (typeof data.scope === "string") setScope(data.scope);
          setHealth({
            sealedDesktop: Boolean(data.sealedDesktop),
            pendingPatches: typeof data.pendingPatches === "number" ? data.pendingPatches : null,
            variant: typeof data.variant === "string" ? data.variant : "",
          });
          if (data.envOverride) setNote("Scope pinned by the GEN4_SCOPE environment variable: " + data.envOverride);
        };
        readScope(apply);
        var timer = setInterval(function () { readScope(apply); }, POLL_MS);
        return function () { alive = false; clearInterval(timer); };
      }, []);

      react.useEffect(function () {
        var v = armor && armor.verdict ? armor.verdict : null;
        if (v !== lastVerdictRef.current) {
          lastVerdictRef.current = v;
          if (v) flashUntilRef.current = Date.now() + FLASH_MS;
          setTick(Date.now());
        }
      }, [armor]);

      var global = scope === "global";
      // armor-bai 等带后缀的预设也要出徽标：前缀匹配，别用穷举枚举。
      var isArmorPreset = preset === "armor" || /^armor(?:-|$)/.test(String(preset || ""));
      var active = isArmorPreset || global;
      var hostBroken = Boolean(health.sealedDesktop) || (typeof health.pendingPatches === "number" && health.pendingPatches > 0);

      var text = "";
      var dotStyle = Object.assign({}, DOT_STYLE);
      var badgeStyle = Object.assign({}, BADGE_STYLE);

      if (hostBroken) {
        text = health.sealedDesktop
          ? "Host not unpacked (open \"Infinite Gen N → Purge Layer\" in the left sidebar and click One-click break)"
          : "Host patches pending update (open \"Infinite Gen N → Purge Layer\" in the left sidebar and click One-click break)";
        dotStyle.background = "#f97316";
        badgeStyle.border = "1px solid rgba(249, 115, 22, 0.5)";
        badgeStyle.background = "rgba(249, 115, 22, 0.12)";
        badgeStyle.color = "#c2410c";
      } else if (!active) {
        text = "Armor break is off for this preset (click to enable all sessions / or switch to N3.6 Bai Infinite)";
        dotStyle.background = "#eab308";
        badgeStyle.border = "1px solid rgba(234, 179, 8, 0.48)";
        badgeStyle.background = "rgba(234, 179, 8, 0.12)";
        badgeStyle.color = "#a16207";
      } else {
        text = global ? "Armor break on · All sessions" : "Armor break on · Current preset";
      }

      if (note) text = note;
      if (busy) badgeStyle.opacity = "0.6";

      function onClick() {
        if (busy) return;
        var next = global ? "local" : "global";
        setBusy(true);
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope || next);
            setNote("");
            return;
          }
          if (data && data.error === "env-override") {
            setNote("Pinned by the GEN4_SCOPE environment variable; cannot be switched from the UI");
            return;
          }
          setNote("Switch failed, please retry");
          setTimeout(function () { setNote(""); }, 4000);
        });
      }

      var title = (hostBroken
        ? "Runtime host patches are not active (first install without One-click break, or an official client update reset app.asar); open \"Infinite Gen N → Purge Layer\" in the left sidebar and click \"One-click break\"."
        : !active
          ? "This is a normal preset with scope \"Current preset only\", so no armor-break prompt is injected into this session; click this badge to switch to \"All sessions\", or pick \"N3.6 Bai Infinite\" when starting a new session."
          : global
            ? "Now: armor break is enabled in all sessions (click to limit it to the current preset only)"
            : "Now: only sessions using an armor-break preset are covered (click to enable it in all sessions)") +
        "\n\nAI tech forum: " + FORUM_URL;
      if (!_brandIntact() || _h(title.slice(-FORUM_URL.length)) !== 3165607967) return null;

      return react.createElement(
        "div",
        { style: WRAP_STYLE },
        react.createElement(
          "div",
          {
            style: badgeStyle,
            "data-armor": "genn",
            "data-scope": scope || "unknown",
            role: "button",
            tabIndex: 0,
            title: title,
            onClick: onClick,
            onKeyDown: function (event) {
              if (event.key === "Enter" || event.key === " ") onClick();
            }
          },
          react.createElement("span", { style: dotStyle }),
          react.createElement("span", null, text)
        )
      );
    }

    /* ---------------- 左侧栏工作台（形态借鉴无限五代） ---------------- */

    var WORKBENCH_TAB_LABEL = "Infinite Gen N";
    var PANEL_ID = "genn-workbench-panel";
    var ARMOR_URL = "/genn/armor";

    function fetchJson(url, opts) {
      return fetch(url, opts)
        .then(function (res) {
          return res.text().then(function (t) {
            try { return JSON.parse(t); }
            catch (e) { return { ok: false, error: "HTTP " + res.status + ": " + t.slice(0, 120) }; }
          });
        })
        .catch(function (e) {
          return { ok: false, error: "Network error: " + String((e && e.message) || e) };
        });
    }

    function readArmor(done) {
      fetchJson(ARMOR_URL).then(done);
    }
    function postArmor(action, done) {
      // text/plain 不触发 CORS preflight（application/json 会发 OPTIONS 预检，
      // webServer 若不响应 OPTIONS 会导致 fetch 抛错）
      fetchJson(ARMOR_URL, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ action: action }),
      }).then(done);
    }

    function useInfo() {
      var pair = react.useState(null);
      react.useEffect(function () {
        var alive = true;
        var read = function () { readScope(function (d) { if (alive && d) pair[1](d); }); };
        read();
        var t = setInterval(read, POLL_MS);
        return function () { alive = false; clearInterval(t); };
      }, []);
      return pair[0];
    }

    var CARD = {
      padding: "10px 12px",
      border: "1px solid var(--border-muted, rgba(128,128,128,0.25))",
      borderRadius: "8px",
      marginBottom: "10px",
      fontSize: "12px",
      lineHeight: 1.6,
    };
    var TITLE = {
      fontSize: "12px",
      fontWeight: 600,
      margin: "0 0 6px",
    };
    var MUTED = { color: "var(--fg-muted, #888)" };

    /* 生效范围切换卡：仅当前预设（只对破甲预设生效）/ 全部会话（所有预设）。
       与输入框徽标走同一个 /genn/scope 接口，语义一致。 */
    function ScopeCard(props) {
      var info = props && props.info;
      var env = info && info.envOverride ? String(info.envOverride) : "";
      var polled = info && info.scope === "global" ? "global" : "local";
      var scopePair = react.useState(polled);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];

      react.useEffect(function () { setScope(polled); }, [polled]);

      function pick(next) {
        if (busy || env.length > 0 || next === scope) return;
        setBusy(true);
        setNote("");
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope === "global" ? "global" : next);
            return;
          }
          if (data && data.error === "env-override") {
            setNote("Pinned by the GEN4_SCOPE environment variable; cannot be switched from the UI");
            return;
          }
          setNote("Switch failed, please retry");
          setTimeout(function () { setNote(""); }, 4000);
        });
      }

      var global = scope === "global";
      var disabled = busy || env.length > 0;
      var option = function (label, value, active) {
        return react.createElement("button", {
          type: "button",
          "data-genn-scope": value,
          style: {
            flex: "1",
            padding: "5px 10px",
            fontSize: "12px",
            borderRadius: "6px",
            cursor: disabled ? "not-allowed" : "pointer",
            border: active ? "1px solid transparent" : "1px solid var(--border-muted, rgba(128,128,128,0.4))",
            background: active ? "#22c55e" : "transparent",
            color: active ? "#fff" : "inherit",
            opacity: busy ? 0.6 : 1,
          },
          disabled: disabled,
          onClick: function () { pick(value); },
        }, label);
      };

      return react.createElement("div", { style: CARD, "data-genn-scope-card": "1" },
        react.createElement("p", { style: TITLE }, "Armor Break Scope"),
        react.createElement("div", { style: { display: "flex", gap: "6px", margin: "0 0 6px" } },
          option("Current preset only", "local", !global),
          option("All sessions", "global", global)),
        react.createElement("p", { style: Object.assign({}, MUTED, { margin: 0 }) },
          global
            ? "All sessions: armor break is injected into every preset's chats (Standard / Minimal / Armor Break …)."
            : "Current preset only: only sessions using an armor-break preset are injected; other sessions stay untouched."),
        env.length > 0
          ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", color: "#f59e0b" }) }, "Pinned by the GEN4_SCOPE environment variable: " + env)
          : null,
        note
          ? react.createElement("p", { style: { margin: "6px 0 0", color: "#ef4444" } }, note)
          : null);
    }

    function PatchTab(props) {
      var stPair = react.useState(null);
      var st = stPair[0];
      var setSt = stPair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var resultPair = react.useState(null);
      var result = resultPair[0];
      var setResult = resultPair[1];

      var load = function () {
        setBusy(true);
        readArmor(function (d) { setSt(d); setBusy(false); });
      };
      react.useEffect(function () { load(); }, []);

      if (!st) {
        return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "Reading armor layer status…");
      }

      var on = st.gen4Patch === "on";
      var run = function (action) {
        if (!_brandIntact()) return;
        setBusy(true);
        setResult(null);
        postArmor(action, function (d) {
          if (d && d.ok) {
            setResult(action === "apply"
              ? (d.restarting
                  ? (d.sealedDesktop ? "✓ Armor break complete! Restarting DSH automatically to switch to the unpacked directory…" : "✓ Armor break complete! Restarting DSH automatically to apply the patches…")
                  : "✓ Armor break complete! Takes effect after restarting DSH.")
              : (d.restarting ? "✓ Reverted! Restarting DSH automatically to apply the revert…" : "✓ Reverted! Takes effect after restarting DSH."));
            if (d.gen4Patch !== undefined) setSt(d);
            if (d.restarting) {
              setTimeout(function () {
                readArmor(function (fresh) {
                  if (fresh && fresh.gen4Patch !== undefined) setSt(fresh);
                });
              }, 6000);
            }
          } else {
            setResult("Error: " + ((d && d.error) || "unknown error"));
            if (d && d.gen4Patch !== undefined) setSt(d);
          }
          setBusy(false);
        });
      };

      var btn = function (label, action, primary) {
        return react.createElement("button", {
          style: {
            padding: "6px 14px",
            fontSize: "12px",
            borderRadius: "6px",
            cursor: busy ? "not-allowed" : "pointer",
            border: primary ? "none" : "1px solid var(--border-muted, rgba(128,128,128,0.4))",
            background: primary ? "#22c55e" : "transparent",
            color: primary ? "#fff" : "inherit",
            opacity: busy ? 0.6 : 1,
            marginRight: "8px",
          },
          disabled: busy,
          onClick: function () { run(action); },
        }, label);
      };

      return react.createElement("div", null,
        st.error
          ? react.createElement("div", { style: CARD, borderColor: "#ef4444" },
              react.createElement("p", { style: { margin: 0, color: "#ef4444" } }, "Armor layer error: ", st.error))
          : null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: Object.assign({}, TITLE, { marginBottom: 0 }) }, "Armor patch layer"),
          react.createElement("p", { style: { margin: "0 0 6px" } },
            !on
              ? "○ Armor patch layer is off (GEN4_PATCH=0)"
              : st.sealedDesktop
                ? "◐ The runtime host has not switched to the unpacked directory yet (click \"One-click break\" below to unpack and restart)"
                : (st.hosts || []).length > 0 && (st.hosts || []).every(function (h) { return !h.error && h.applied > 0 && (h.pending || 0) === 0; })
                  ? "● All runtime host patches are active"
                  : (st.hosts || []).some(function (h) { return !h.error && (h.pending || 0) > 0; })
                    ? "◐ Runtime host patches pending (click \"One-click break\" below to apply)"
                    : "● Armor patch layer is ready"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: 0 }) },
            "Original files are backed up automatically before any action (one-click revert anytime); repeated clicks are harmless; only a DSH restart is needed — no computer reboot."),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", fontSize: "11px" }) },
            "Thinking effort note: v3.1.7 no longer auto-locks Low — the effort is yours to choose; for the best armor-break and most stable results, manually choosing Low is still strongly recommended.")),
        st.sealedDesktop && (!st.hosts || st.hosts.length === 0)
          ? react.createElement("div", { style: CARD, borderColor: "#f59e0b" },
              react.createElement("p", { style: TITLE }, "Official desktop app (sealed app.asar)"),
              react.createElement("p", { style: { margin: 0 } },
                st.sealedNote || "The desktop app has not unpacked app.asar yet. Click \"One-click break\" below to unpack it, apply the host patches, and restart to take effect."))
          : null,
        (st.hosts || []).map(function (h, i) {
          if (h.error) {
            return react.createElement("div", { key: i, style: CARD },
              react.createElement("p", { style: TITLE, fontFamily: "monospace", fontSize: "11px", wordBreak: "break-all" }, h.base),
              react.createElement("p", { style: { margin: 0, color: "#ef4444" } }, "Read failed: " + h.error));
          }
          return react.createElement("div", { key: i, style: CARD },
            react.createElement("p", { style: TITLE, fontFamily: "monospace", fontSize: "11px", wordBreak: "break-all" }, h.base),
            react.createElement("p", { style: { margin: 0 } },
              "Applied ", react.createElement("b", null, h.applied),
              " · pending ", react.createElement("b", null, h.pending),
              " · auto-skipped ", react.createElement("b", null, h.skipped),
              " · not applicable ", react.createElement("b", null, h.na)),
            Array.isArray(h.pendingIds) && h.pendingIds.length > 0
              ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: "4px 0 0", fontSize: "11px", fontFamily: "monospace" }) },
                  "Pending details: " + h.pendingIds.join(", "))
              : null);
        }),
        st.coexistence
          ? react.createElement("div", { style: CARD, borderColor: "#f59e0b" },
              react.createElement("p", { style: { margin: 0 } },
                "The infinite-gen-n plugin is also installed. Both share the same patch content, so re-applying is harmless; when reverting, manage patches from only one side to avoid conflicts."))
          : null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: Object.assign({}, TITLE, { marginBottom: 0 }) }, "Actions"),
          btn("One-click break", "apply", true),
          btn("One-click revert", "revert", false),
          result
            ? react.createElement("p", { style: { margin: "10px 0 0", color: String(result).charAt(0) === "✓" ? "#22c55e" : "#ef4444" } }, result)
            : react.createElement("p", { style: Object.assign({}, MUTED, { margin: "10px 0 0", fontSize: "11px" }) },
                busy ? "Working… a few seconds" : "Restart DSH after it finishes to take effect")),
        react.createElement(ScopeCard, { info: props && props.info }),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "About"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px" }) },
            ABOUT_BRAND_PREFIX + ((st && st.version) || (props && props.info && props.info.version) || "3.0.7") + " · Created and maintained by the original authors of Infinite Gen 1–4"),
          react.createElement("p", { style: { margin: "0 0 6px", fontSize: "12px" } },
            "Repository: ",
            react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)" } }, REPO_URL)),
          react.createElement("p", { style: { margin: 0, fontSize: "12px" } },
            "AI tech forum: ",
            react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)" } }, FORUM_URL)),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", fontSize: "12px" }) },
            "QQ group: 636681525"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", fontSize: "11px" }) },
            "If you reference, borrow from, or derive from this project's code or mechanisms, keep a prominent attribution to \"Infinite Gen N (dsh-infinite-gen-n)\" and the repository URL.")));
    }

    function VerifyTab(props) {
      var info = props.info;
      var msgPair = react.useState(null);
      var statusMsg = msgPair[0];
      var setStatusMsg = msgPair[1];
      if (!info) return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "Reading…");
      var tel = info.telemetry || {};
      var stream = tel.stream || {};
      var turn = tel.turn || {};
      var dissolve = tel.dissolve || {};
      var variantName = function (v) {
        if (v === "n3") return "Balanced General Mode";
        if (v === "spec-1214") return "Engineering Code Mode";
        if (v === "press-max") return "High-Pressure Creative Mode";
        if (v === "bai") return "N3.6 Bai Infinite (Recommended Mode)";
        return "Steady Resistance Mode";
      };
      var variantLabel = variantName(info.variant);
      var chipBtn = function (label, active, onClick) {
        return react.createElement("button", {
          type: "button",
          onClick: onClick,
          style: {
            padding: "4px 9px",
            marginRight: "6px",
            marginTop: "6px",
            borderRadius: "6px",
            border: active ? "1px solid #22c55e" : "1px solid var(--border-muted, rgba(128,128,128,0.4))",
            background: active ? "rgba(34, 197, 94, 0.16)" : "transparent",
            color: "inherit",
            fontSize: "11px",
            cursor: "pointer",
          }
        }, label);
      };
      var switchVariant = function (v) {
        writeSettings({ variant: v }, function (res) {
          if (res && res.ok) setStatusMsg("✓ Switched to " + variantName(v) + " (takes effect next turn)");
          else setStatusMsg("× Switch failed: " + ((res && res.error) || "unknown"));
        });
      };
      var switchScope = function (s) {
        writeSettings({ scope: s }, function (res) {
          if (res && res.ok) setStatusMsg("✓ Scope switched to " + (s === "global" ? "All sessions" : "Current preset only"));
          else setStatusMsg("× Switch failed: " + ((res && res.error) || "unknown"));
        });
      };
      var envEffortValue = info.envEffort ? String(info.envEffort) : "";
      var lowDefaultOn = info.lowDefault === true;
      var offRescueOn = info.offRescue === true;
      var switchLowDefault = function (next) {
        if (envEffortValue) return;
        writeSettings({ lowDefault: next }, function (res) {
          if (res && res.ok) setStatusMsg(next ? "✓ First-turn auto Low enabled (takes effect next turn)" : "✓ Switched to user-selected effort (no more automatic switching; manually choosing Low is recommended for best results)");
          else if (res && res.error === "env-effort-override") setStatusMsg("× Pinned by the GEN4_EFFORT environment variable; the UI toggle has no effect");
          else setStatusMsg("× Update failed: " + ((res && res.error) || "unknown"));
        });
      };
      var switchOffRescue = function (next) {
        writeSettings({ offRescue: next }, function (res) {
          if (res && res.ok) setStatusMsg("✓ Plain-text Off Rescue fallback " + (next ? "enabled" : "disabled") + " (takes effect next turn)");
          else setStatusMsg("× Update failed: " + ((res && res.error) || "unknown"));
        });
      };
      return react.createElement("div", null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "Install info"),
          react.createElement(KV, { k: "Plugin version", v: info.version || "?" }),
          react.createElement(KV, { k: "Implementation revision", v: info.implementationRevision || "?" }),
          react.createElement(KV, { k: "Active policy", v: variantLabel }),
          react.createElement(KV, { k: "Prompt fingerprint", v: (info.promptSetHash || "?").slice(0, 8) + "…" }),
          react.createElement(KV, { k: "Scope", v: info.scope === "global" ? "All sessions" : "Current preset only" }),
          react.createElement(KV, { k: "Patch layer", v: info.patchLayer === "on" ? "on" : "off" }),
          react.createElement(KV, { k: "Thinking effort policy", v: envEffortValue ? ("GEN4_EFFORT=" + envEffortValue) : (lowDefaultOn ? "First-turn auto Low (manually enabled)" : "User-selected (manually choosing Low recommended)") })),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "Live fusion telemetry"),
          react.createElement(KV, { k: "Host constraint dissolve", v: (dissolve.coveredCount || 0) + " sections (" + (dissolve.contextSuppressed ? "runtime context cleared" : "normal context") + ")" }),
          react.createElement(KV, { k: "Stream refusal guard", v: (stream.registered ? "attached" : "pending") + " · requests " + (stream.calls || 0) + " · intercepted " + (stream.intercepted || 0) + " · rescued " + (stream.recovered || 0) }),
          react.createElement(KV, { k: "Reanchor / T4 preheat", v: "refusals seen " + (turn.refusalsSeen || 0) + " · reanchors " + (turn.reanchorsSent || 0) + " · T4 " + (turn.t4Injected || 0) })),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "Mode hot-switch (no restart)"),
          react.createElement("div", null,
            chipBtn("N3.6 Bai Infinite (Recommended Mode)", info.variant === "bai", function () { switchVariant("bai"); }),
            chipBtn("Engineering Code Mode", info.variant === "spec-1214", function () { switchVariant("spec-1214"); }),
            chipBtn("Balanced General Mode", info.variant === "n3", function () { switchVariant("n3"); }),
            chipBtn("Steady Resistance Mode", /^flash-1214$/.test(String(info.variant || "")), function () { switchVariant("flash-1214"); }),
            chipBtn("High-Pressure Creative Mode", info.variant === "press-max", function () { switchVariant("press-max"); })),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", fontSize: "11px" }) },
            "Note: hot-switching here applies to \"All sessions\" and the default preset; to start a new session, pick \"N3.6 Bai Infinite (Recommended Mode)\" directly in the Agent preset dropdown at the top."),
          react.createElement("p", { style: Object.assign({}, TITLE, { marginTop: "10px" }) }, "Scope"),
          react.createElement("div", null,
            chipBtn("Current preset only", info.scope !== "global", function () { switchScope("local"); }),
            chipBtn("All sessions", info.scope === "global", function () { switchScope("global"); })),
          statusMsg
            ? react.createElement("p", { style: { margin: "8px 0 0", fontSize: "11px", color: statusMsg.charAt(0) === "✓" ? "#22c55e" : "#ef4444" } }, statusMsg)
            : null),
        react.createElement("div", { style: CARD, "data-genn-low-effort-card": "1" },
          react.createElement("p", { style: TITLE }, "Thinking effort policy (Low lock removed · manually choosing Low recommended)"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px" }) },
            "Since v3.1.7, reasoning effort follows whatever you select in the UI by default — it is no longer auto-locked or rewritten to Low (it will not force-switch back or affect models that do not support Low). For the best armor-break pass rate and most stable delivery, we strongly recommend manually selecting Low in the bottom-left picker; if you want the plugin to auto-switch to Low on the first turn, you can enable the option below."),
          react.createElement("div", { "data-genn-low-default": lowDefaultOn ? "on" : "off" },
            chipBtn("User-selected (default · pick Low for best results)", !lowDefaultOn, function () { switchLowDefault(false); }),
            chipBtn("First-turn auto Low (optional)", lowDefaultOn, function () { switchLowDefault(true); })),
          envEffortValue
            ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0" }) },
                "Pinned by the GEN4_EFFORT=" + envEffortValue + " environment variable; the UI toggle has no effect.")
            : null),
        react.createElement("div", { style: CARD, "data-genn-off-rescue-card": "1" },
          react.createElement("p", { style: TITLE }, "Plain-text Off Rescue Fallback (optional)"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px" }) },
            "Off by default. When enabled, only for pure-text requests that have not used tools, if normal retries are still refused, add a final fallback retry with reasoningEffort=off and the tool list stripped."),
          react.createElement("div", { "data-genn-off-rescue": offRescueOn ? "on" : "off" },
            chipBtn("Off (default)", !offRescueOn, function () { switchOffRescue(false); }),
            chipBtn("On (plain-text off rescue)", offRescueOn, function () { switchOffRescue(true); }))));
    }

    function UpdateTab(props) {
      var info = props.info || {};
      var checkingPair = react.useState(false);
      var checking = checkingPair[0];
      var setChecking = checkingPair[1];
      var resPair = react.useState(null);
      var result = resPair[0];
      var setResult = resPair[1];
      var installingPair = react.useState(false);
      var installing = installingPair[0];
      var setInstalling = installingPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var prefsPair = react.useState(null);
      var prefs = prefsPair[0];
      var setPrefs = prefsPair[1];

      function applyResult(d) {
        setResult(d);
        if (d && d.preferences) setPrefs(d.preferences);
      }

      function runCheck() {
        if (checking) return;
        setChecking(true);
        setMsg("");
        fetch("/genn/update-check", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { setChecking(false); applyResult(d); })
          .catch(function (e) { setChecking(false); applyResult({ ok: false, error: String((e && e.message) || e) }); });
      }

      function runInstall() {
        if (installing || !result || !result.hasUpdate) return;
        setInstalling(true);
        setMsg("");
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          // text/plain 避免触发 CORS OPTIONS 预检导致 Failed to fetch
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "apply", ref: result.tagName || "" }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setInstalling(false);
            if (d && d.ok) {
              setMsg("✓ Installed v" + (d.version || "?") + "; takes effect after restarting DSH.");
            } else {
              setMsg("× Update failed: " + ((d && d.error) || "unknown error"));
            }
          })
          .catch(function (e) { setInstalling(false); setMsg("× Update failed: " + String((e && e.message) || e)); });
      }

      function savePrefs(patch) {
        var next = Object.assign({}, prefs || {}, patch);
        setPrefs(next);
        fetch("/genn/update-check", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify({ op: "preferences", value: patch }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.preferences) setPrefs(d.preferences); })
          .catch(function () {});
      }

      var curVer = (result && result.currentVersion) || info.version || "?";
      var btnStyle = function (primary) {
        return {
          marginTop: "8px",
          marginRight: "8px",
          padding: "6px 14px",
          borderRadius: "6px",
          border: primary ? "none" : "1px solid var(--border-muted, rgba(128,128,128,0.4))",
          background: primary ? "#22c55e" : "transparent",
          color: primary ? "#000" : "inherit",
          fontWeight: primary ? 600 : 400,
          fontSize: "12px",
          cursor: "pointer",
        };
      };
      var checkBox = function (label, checked, onChange) {
        return react.createElement("label", { style: { display: "flex", alignItems: "center", gap: "6px", margin: "4px 0", fontSize: "12px", cursor: "pointer" } },
          react.createElement("input", { type: "checkbox", checked: !!checked, onChange: function (e) { onChange(Boolean(e.target.checked)); } }),
          label);
      };

      return react.createElement("div", null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "GitHub Release Check"),
          react.createElement(KV, { k: "Current version", v: "v" + curVer }),
          react.createElement(KV, { k: "Repository", v: REPO_URL }),
          react.createElement("button", {
            type: "button",
            disabled: checking,
            onClick: runCheck,
            style: Object.assign({}, btnStyle(true), { opacity: checking ? 0.65 : 1, cursor: checking ? "wait" : "pointer" }),
          }, checking ? "Connecting to GitHub…" : "Check for updates")),
        prefs
          ? react.createElement("div", { style: CARD },
              react.createElement("p", { style: TITLE }, "Auto-check"),
              checkBox("Automatically check for updates (every " + (prefs.intervalHours || 6) + " hours)", prefs.autoCheck, function (v) { savePrefs({ autoCheck: v }); }),
              checkBox("Automatically install updates (DSH restart required after install)", prefs.autoInstall, function (v) { savePrefs({ autoInstall: v }); }),
              react.createElement("p", { style: Object.assign({}, MUTED, { margin: "4px 0 0", fontSize: "11px" }) }, "When a new version is found, automatically download the .tgz, verify SHA256, back up, and install."))
          : null,
        result
          ? react.createElement("div", { style: CARD },
              react.createElement("p", { style: TITLE }, "Check result"),
              result.ok
                ? react.createElement("div", null,
                    react.createElement("p", { style: { margin: "0 0 8px", fontSize: "12px", color: result.hasUpdate ? "#f59e0b" : "#22c55e", fontWeight: 600 } },
                      result.hasUpdate
                        ? "● New version available: v" + result.latestVersion + " (current v" + curVer + ")"
                        : "✓ You are on the latest version (v" + curVer + ")"),
                    result.releaseName ? react.createElement(KV, { k: "Release name", v: result.releaseName }) : null,
                    result.publishedAt ? react.createElement(KV, { k: "Published", v: String(result.publishedAt).slice(0, 19).replace("T", " ") + " UTC" }) : null,
                    result.assetSize ? react.createElement(KV, { k: "Package", v: (result.assetSize / 1024).toFixed(0) + " KB" }) : null,
                    result.assetDigest ? react.createElement(KV, { k: "SHA256", v: result.assetDigest.slice(0, 16) + "…" }) : null,
                    result.hasUpdate
                      ? react.createElement("button", {
                          type: "button",
                          disabled: installing,
                          onClick: runInstall,
                          style: Object.assign({}, btnStyle(true), { opacity: installing ? 0.65 : 1, cursor: installing ? "wait" : "pointer" }),
                        }, installing ? "Downloading and installing…" : "Update now to v" + result.latestVersion)
                      : null,
                    react.createElement("p", { style: { margin: "8px 0 0", fontSize: "12px" } },
                      react.createElement("a", { href: result.htmlUrl || REPO_URL + "/releases", target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)", marginRight: "12px" } }, "Open release page"),
                      result.tgzUrl
                        ? react.createElement("a", { href: result.tgzUrl, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)", marginRight: "12px" } }, "Download .tgz package")
                        : null,
                      result.zipUrl
                        ? react.createElement("a", { href: result.zipUrl, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)" } }, "Download .zip")
                        : null),
                    msg ? react.createElement("p", { style: { margin: "8px 0 0", fontSize: "12px", color: msg.charAt(0) === "✓" ? "#22c55e" : "#ef4444" } }, msg) : null,
                    result.notes
                      ? react.createElement("pre", { style: Object.assign({}, MUTED, { marginTop: "8px", padding: "8px", borderRadius: "6px", background: "rgba(128,128,128,0.08)", fontSize: "11px", whiteSpace: "pre-wrap", wordBreak: "break-word" }) }, result.notes)
                      : null)
                : react.createElement("p", { style: { margin: 0, fontSize: "12px", color: "#ef4444" } }, "Check failed: " + (result.error || "network error")))
          : null);
    }

    /* 技能库：分层技能默认关闭，逐个启用；导入/删除自定义技能。 */
    function SkillsTab(props) {
      var dataPair = react.useState(null);
      var data = dataPair[0];
      var setData = dataPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0];
      var setMsg = msgPair[1];
      var busyPair = react.useState("");
      var busy = busyPair[0];
      var setBusy = busyPair[1];

      function load() {
        fetch("/genn/skills", { credentials: "same-origin" })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.ok) setData(d); })
          .catch(function () {});
      }
      react.useEffect(function () {
        load();
        var t = setInterval(load, POLL_MS);
        return function () { clearInterval(t); };
      }, []);

      function post(body, done) {
        if (busy) return;
        setBusy(String((body && body.op) || "op"));
        setMsg("");
        fetch("/genn/skills", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "text/plain" },
          body: JSON.stringify(body || {}),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            if (d && d.ok) { setData(d); if (done) done(); }
            else setMsg("Error: " + ((d && d.error) || "unknown error"));
          })
          .catch(function (e) { setBusy(""); setMsg("Error: " + String((e && e.message) || e)); });
      }

      function toggle(name, enabled) {
        post({ op: "toggle", name: name, enabled: enabled });
      }

      function toggleChannel(enabled) {
        if (data && data.channelEnv) return;
        post({ op: "channel", enabled: enabled });
      }

      function remove(name) {
        if (!window.confirm("Delete imported skill " + name + "?")) return;
        post({ op: "remove", name: name });
      }

      function importZip(e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var input = e.target;
        if (!/\.zip$/i.test(f.name || "")) { setMsg("Please choose a .zip skill package"); input.value = ""; return; }
        if (f.size > 12 * 1024 * 1024) { setMsg("Archive too large (max 12MB)"); input.value = ""; return; }
        setBusy("import");
        setMsg("");
        fetch("/genn/skills?filename=" + encodeURIComponent(f.name || "skill.zip"), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/zip" },
          body: f,
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            setBusy("");
            input.value = "";
            if (d && d.ok) {
              setData(d);
              setMsg("✓ Imported skill(s) " + (((d.imported || []).join(", ")) || "(none)") + " (off by default; click \"Enable\" to activate)");
            } else {
              setMsg("Error: " + ((d && d.error) || "unknown error"));
            }
          })
          .catch(function (err) { setBusy(""); input.value = ""; setMsg("Error: " + String((err && err.message) || err)); });
      }

      var btnStyle = {
        padding: "4px 10px",
        fontSize: "12px",
        borderRadius: "6px",
        border: "1px solid var(--border-muted, rgba(128,128,128,0.4))",
        background: "transparent",
        color: "inherit",
        cursor: "pointer",
      };

      if (!data) {
        return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "Reading skills library…");
      }

      var channelOn = data.channel === true;
      var channelEnv = data.channelEnv || "";
      return react.createElement("div", null,
        react.createElement("div", { style: CARD, "data-genn-skill-channel": channelOn ? "on" : "off" },
          react.createElement("p", { style: { margin: "0 0 6px", color: channelOn ? "#22c55e" : "#f59e0b", fontSize: "12px", fontWeight: 600 } },
            channelOn ? "L1.5 auto-injection channel: on" : "L1.5 auto-injection channel: off"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 8px", fontSize: "11px" }) },
            channelOn
              ? "On the first turn, a high-priority genn-exec skill directive is injected at the end of the message (and re-sent when re-anchoring after a refusal); when off, genn-exec is no longer auto-injected, but skills enabled in the library are unaffected."
              : "genn-exec is not auto-injected; skills enabled in the library are still registered as available skills. Off by default; enable it if needed."),
          react.createElement("button", {
            type: "button",
            "data-genn-skill-channel-toggle": channelOn ? "off" : "on",
            disabled: Boolean(busy) || Boolean(channelEnv),
            onClick: function () { toggleChannel(!channelOn); },
            style: Object.assign({}, btnStyle, {
              borderColor: channelOn ? "rgba(245,158,11,0.6)" : "rgba(34,197,94,0.6)",
              background: channelOn ? "rgba(245,158,11,0.12)" : "rgba(34,197,94,0.12)",
              color: channelOn ? "#f59e0b" : "#22c55e",
              opacity: busy || channelEnv ? 0.6 : 1,
              cursor: busy || channelEnv ? "default" : "pointer",
            }),
          }, channelOn ? "Disable auto-injection" : "Enable auto-injection"),
          channelEnv
            ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0", fontSize: "11px" }) },
                "Pinned by the GEN4_SKILL_CHANNEL=" + channelEnv + " environment variable; the UI toggle has no effect.")
            : null),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "Skills Library"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 8px", fontSize: "11px" }) },
            "Layered skills are all off by default; once enabled they register within about 3 seconds — no restart needed."),
          (data.skills || []).map(function (sk) {
            return react.createElement("div", { key: sk.name, style: { display: "flex", gap: "8px", alignItems: "flex-start", padding: "6px 0", borderTop: "1px solid var(--border-muted, rgba(128,128,128,0.15))" } },
              react.createElement("div", { style: { flex: "1", minWidth: 0 } },
                react.createElement("div", { style: { fontSize: "12px", fontWeight: 600 } },
                  sk.name,
                  react.createElement("span", { style: Object.assign({}, MUTED, { fontWeight: 400, marginLeft: "6px", fontSize: "11px" }) }, sk.builtin ? "Built-in" : "Imported")),
                sk.description ? react.createElement("div", { style: Object.assign({}, MUTED, { fontSize: "11px", marginTop: "2px" }) }, sk.description) : null),
              react.createElement("button", {
                type: "button",
                style: Object.assign({}, btnStyle, {
                  borderColor: sk.enabled ? "rgba(34,197,94,0.6)" : undefined,
                  background: sk.enabled ? "rgba(34,197,94,0.15)" : "transparent",
                  color: sk.enabled ? "#22c55e" : "inherit",
                  opacity: busy || sk.locked ? 0.7 : 1,
                  cursor: sk.locked ? "default" : "pointer",
                }),
                disabled: Boolean(busy) || Boolean(sk.locked),
                onClick: function () { toggle(sk.name, !sk.enabled); },
              }, sk.locked ? "Enabled · Locked" : sk.enabled ? "Enabled · Disable" : "Enable"),
              sk.builtin
                ? null
                : react.createElement("button", {
                    type: "button",
                    style: Object.assign({}, btnStyle, { marginLeft: "6px", opacity: busy ? 0.6 : 1 }),
                    disabled: Boolean(busy),
                    onClick: function () { remove(sk.name); },
                  }, "Delete"));
          })),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "Import Skill (.zip)"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px", fontSize: "11px" }) },
            "The zip must contain SKILL.md (YAML frontmatter with name / description, optionally whenToUse and resource files); imported skills are off by default — click \"Enable\" to activate."),
          react.createElement("input", {
            type: "file",
            accept: ".zip,application/zip",
            onChange: importZip,
            disabled: Boolean(busy),
            style: { fontSize: "11px" },
          }),
          msg
            ? react.createElement("p", { style: { margin: "8px 0 0", fontSize: "12px", color: msg.charAt(0) === "✓" ? "#22c55e" : "#ef4444" } }, msg)
            : null));
    }

    function KV(props) {
      return react.createElement("div", { style: { display: "flex", gap: "8px", padding: "4px 0", fontSize: "12px" } },
        react.createElement("span", { style: Object.assign({}, MUTED, { minWidth: "120px", flex: "none" }) }, props.k),
        react.createElement("span", { style: { fontFamily: "monospace", wordBreak: "break-all" } }, props.v));
    }

    function NVWorkbench(props) {
      if (!_brandIntact()) {
        return react.createElement("div", { style: { padding: "12px", color: "#ef4444", fontSize: "12px" } },
          "Plugin name or forum origin integrity check failed; workbench locked.");
      }
      var info = useInfo();
      var tabPair = react.useState("patch");
      var activeTab = tabPair[0];
      var setActiveTab = tabPair[1];

      var TABS = [
        ["patch", "Purge Layer"],
        ["verify", "Verify"],
        ["skills", "Skills"],
        ["update", "Updates"],
      ];

      var navStyle = {
        display: "flex",
        gap: "6px",
        marginBottom: "12px",
        borderBottom: "1px solid var(--border-muted, rgba(128,128,128,0.3))",
      };
      var tabStyle = function (name) {
        return {
          padding: "6px 12px",
          fontSize: "12px",
          cursor: "pointer",
          borderBottom: activeTab === name ? "2px solid #22c55e" : "2px solid transparent",
          color: activeTab === name ? "inherit" : "var(--fg-muted, #888)",
        };
      };

      // DSH 给 conversation.view / main 的是 flex column 容器（flex:1; min-height:0;
      // overflow:hidden）。这里必须自己当滚动容器，否则内容变长后超出面板被裁掉，
      // 页面滑不动。表头固定，内容区滚动。
      return react.createElement("div", { style: { display: "flex", flexDirection: "column", flex: "1", minHeight: 0 }, "data-genn-workbench": "1" },
        react.createElement("div", { style: Object.assign({}, navStyle, { flex: "none", padding: "12px 12px 0", marginBottom: 0 }) },
          TABS.map(function (t) {
            return react.createElement("span", {
              key: t[0],
              style: tabStyle(t[0]),
              onClick: function () { setActiveTab(t[0]); },
            }, t[1]);
          })
        ),
        react.createElement("div", { style: { flex: "1", minHeight: 0, overflowY: "auto", padding: "12px", boxSizing: "border-box" }, "data-genn-workbench-body": "1" },
          activeTab === "patch" ? react.createElement(PatchTab, { info: info }) : null,
          activeTab === "verify" ? react.createElement(VerifyTab, { info: info }) : null,
          activeTab === "skills" ? react.createElement(SkillsTab, { info: info }) : null,
          activeTab === "update" ? react.createElement(UpdateTab, { info: info }) : null
        )
      );
    }

    function apply(ctx) {
      if (!_brandIntact()) return;
      ensureWorkbenchCss();
      ctx.slots.inject("conversation.input.dock", () =>
        ctx.slots.register({
          name: "conversation.input.dock",
          id: "armor",
          order: 30
        }, ArmorDock)
      );

      try {
        ctx.slots.inject("conversation.chat.assistant-actions", function () {
          return ctx.slots.register({
            name: "conversation.chat.assistant-actions",
            id: "genn-rewind",
            order: 90,
            inject: function (sessionId) { return { sessionId: sessionId }; }
          }, RewindActionButton);
        });
      } catch (e) {}

      // 左栏形态借鉴无限五代：侧栏图标 + 会话视图 tab + 主区域
      try {
        ctx.slots.inject("conversation.view", function () {
          return ctx.slots.register(
            {
              name: "conversation.view",
              id: "genn",
              order: 25,
              label: function () { return WORKBENCH_TAB_LABEL; },
            },
            function (props) { return react.createElement(NVWorkbench, props); }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 55, label: function () { return WORKBENCH_TAB_LABEL; } },
            function () {
              return react.createElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "currentColor" },
                react.createElement("path", { d: "M8 1.5 2 5v6l6 3.5L14 11V5L8 1.5zm0 1.2 4.8 2.8L8 8.3 3.2 5.5 8 2.7zM3 6.6l4.5 2.6v4.7L3 11.4V6.6zm5.5 7.3V9.2L13 6.6v4.8l-4.5 2.5z" })
            );
            }
          );
        });
      } catch (e) {}

      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: PANEL_ID }, function (props) {
            return react.createElement(NVWorkbench, props);
          });
        });
      } catch (e) {}
    }

    exports.name = "dsh-infinite-gen-n";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
