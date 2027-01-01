import { els } from './state.js';
/* ========================
         5. 工具函式
      ======================== */
      function escapeHtml(str) {
        return String(str ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      function fmtMMSS(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
      }

      function fmtMB(bytes) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
      }

      let toastTimer = null;
      function showToast(msg) {
        els.toast.textContent = msg;
        els.toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2200);
      }

      async function copyText(text, label = "已複製到剪貼簿") {
        const content = String(text ?? "");
        if(!content.trim()){showToast("沒有可複製的內容");return false}
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            await navigator.clipboard.writeText(content);
            showToast(label);
            return true;
          }
        } catch {}
        let ok = false;
        const ta = document.createElement("textarea");
        ta.value = content;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.top = "0";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, content.length);
        try {
          ok = Boolean(document.execCommand("copy"));
        } catch {
          ok = false;
        }
        ta.remove();
        if (ok) {
          showToast(label);
          return true;
        }
        const preview=document.createElement("dialog")
        preview.style.cssText="width:min(90vw,560px);box-sizing:border-box"
        const input=document.createElement("textarea"),close=document.createElement("button")
        input.value=content;input.readOnly=true;input.rows=10;input.style.width="100%"
        close.textContent="關閉";close.onclick=()=>preview.close()
        preview.append("剪貼簿受限，請手動複製下方文字。",input,close)
        preview.onclose=()=>preview.remove();document.body.append(preview);preview.showModal();input.select()
        return false;
      }

      function normalizeAudioMime(file) {
        const raw = (file.type || "").toLowerCase().trim();
        const ext = (file.name.split(".").pop() || "").toLowerCase();
        const map = {
          mp3: "audio/mp3",mp4:"video/mp4",
          wav: "audio/wav",
          m4a: "audio/mp4",
          aac: "audio/aac",
          ogg: "audio/ogg",
          opus: "audio/ogg",
          flac: "audio/flac",
          webm: "audio/webm",
          aif: "audio/aiff",
          aiff: "audio/aiff"
        };
        if (raw === "audio/x-m4a") return "audio/mp4";
        if (raw === "audio/x-wav" || raw === "audio/wave") return "audio/wav";
        if (raw === "audio/x-flac") return "audio/flac";
        if (raw && raw.startsWith("audio/")) return raw;
        return map[ext] || "audio/mp3";
      }

      function setStatus(text, pct = null) {
        els.statusBox.classList.remove("hidden");
        els.statusText.textContent = text;
        if (pct !== null) {
          els.progressFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        }
      }

      function hideStatus() {
        els.statusBox.classList.add("hidden");
        els.progressFill.style.width = "0%";
      }

      function showError(htmlContent) {
        els.errorBox.innerHTML = htmlContent;
        els.errorBox.classList.remove("hidden");
      }

      function hideError() {
        els.errorBox.classList.add("hidden");
        els.errorBox.innerHTML = "";
      }
export { escapeHtml, fmtMMSS, fmtMB, showToast, copyText, normalizeAudioMime, setStatus, hideStatus, showError, hideError };
