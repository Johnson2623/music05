import {summarize} from "./changes.js";
import {scanWindows} from "./segments.js";
import { yieldToUI, extractNativeSpectrumAndStereo, decimateToMidSideAnalysis } from './spectrum.js';
import { dspV4EngineKernel } from './kernel.js';
// 內嵌 Blob Web Worker 執行器（無外部檔案，若瀏覽器受限則自動回退主執行緒）
      function runDspV4InWorker(payload, onProgress, signal) {
        return new Promise((resolve, reject) => {
          if (typeof Worker !== "function" || typeof Blob !== "function" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
            reject(new Error("WORKER_UNAVAILABLE"));
            return;
          }
          let worker = null;
          let blobUrl = "";
          try {
            const workerSrc = [
              '"use strict";',
              `const __kernel = (${dspV4EngineKernel.toString()})();`,
              "self.onmessage = function(ev) {",
              "  try {",
              "    const res = __kernel.runDspV4Pipeline(ev.data, function(msg, pct) {",
              '      self.postMessage({ type: "progress", msg: msg, pct: pct });',
              "    });",
              '    self.postMessage({ type: "done", result: res });',
              "  } catch (err) {",
              '    self.postMessage({ type: "error", message: (err && err.message) ? err.message : String(err) });',
              "  }",
              "};"
            ].join("\n");
            const blob = new Blob([workerSrc], { type: "application/javascript" });
            blobUrl = URL.createObjectURL(blob);
            worker = new Worker(blobUrl);
          } catch (err) {
            if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch {} }
            reject(err);
            return;
          }
          const cleanup = () => {
            if (worker) { try { worker.terminate(); } catch {} worker = null; }
            if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch {} blobUrl = ""; }
          };
          signal?.addEventListener("abort",()=>{cleanup();reject(signal.reason)}, {once:true});
          if(signal?.aborted){cleanup();reject(signal.reason);return}
          worker.onmessage = (ev) => {
            const d = ev.data || {};
            if (d.type === "progress") {
              if (typeof onProgress === "function") onProgress(d.msg, d.pct);
            } else if (d.type === "done") {
              cleanup();
              resolve(d.result);
            } else if (d.type === "error") {
              cleanup();
              reject(new Error(d.message || "Worker DSP 執行異常"));
            }
          };
          worker.onerror = (ev) => {
            cleanup();
            reject(new Error(ev?.message || "Worker 啟動受阻"));
          };
          try {
            // 不 detach buffer，確保若極端 CSP 環境阻擋 Worker 時仍可零損失備援主執行緒
            worker.postMessage(payload);
          } catch (err) {
            cleanup();
            reject(err);
          }
        });
      }

      // 共用純前端核心 DSP v4 音訊分析引擎（同時支援原曲分析與 Suno 成品回測比對）
      async function scanWindow(audioBuf, onProgress, signal) {
        const t0 = performance.now();
        const report = typeof onProgress === "function" ? onProgress : () => {};
        const durationSec = Math.max(1, Math.round(audioBuf.duration));
        const nativeSr = audioBuf.sampleRate;
        const channels = audioBuf.numberOfChannels;

        await yieldToUI();
          signal?.throwIfAborted();
        report("v4 [0/6]：量測原生 6 頻段光譜與低／中／高三頻段立體聲寬度...", 18);
        const specStats = extractNativeSpectrumAndStereo(audioBuf, 96);

        await yieldToUI();
        report("準備 Mid/Side 雙軌降採樣並啟動背景 Web Worker...", 25);
        const { mid, side, sr } = decimateToMidSideAnalysis(audioBuf, 11025, audioBuf.duration+1);

        const payload = { mid, side, sr, durationSec, nativeSr, channels, specStats };
        let res = null;
        let usedWorker = false;
        try {
          res = await runDspV4InWorker(payload, report, signal);
          usedWorker = true;
        } catch {
          signal?.throwIfAborted();
          report("目前環境不支援 Blob Worker，自動改於主執行緒完成 v4 MIR 運算...", 35);
          await yieldToUI();
          res = dspV4EngineKernel().runDspV4Pipeline(payload, report);
        }
        // Store linear peak amplitudes at 50 Hz from the original PCM for zooming.
        const bins=Math.ceil(audioBuf.duration*50);
        const peaks=new Float32Array(bins);
        for(let channel=0;channel<Math.min(2,channels);channel++){
          const samples=audioBuf.getChannelData(channel);
          for(let j=0;j<bins;j++){
            let peak=peaks[j];
            const end=Math.min(samples.length,Math.floor((j+1)*nativeSr/50));
            for(let k=Math.floor(j*nativeSr/50);k<end;k++)peak=Math.max(peak,Math.abs(samples[k]));
            peaks[j]=Math.min(1,peak);
          }
        }
        res.wavePeaks=peaks;
        res.usedWorker = usedWorker;
        res.elapsedMs = Math.round(performance.now() - t0);
        return res;
      }
export function analyzeAudioBufferCore(buf,progress,signal){return scanWindows(buf,scanWindow,progress,signal).then(summarize)}
