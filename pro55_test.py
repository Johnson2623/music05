"""Paid or --free analysis to report, clipboard, prompts and user corrections, using mocked HTTP."""
import copy
import sys

free = "--free" in sys.argv
tier = "free_key" if free else "paid_key"
import functools
import http.server
import json
import pathlib
import random
import shutil
import tempfile
import threading
import wave

from playwright.sync_api import sync_playwright


def section(index, label):
    return {
        "label": label, "start_mmss": f"00:{2 * index:02}", "end_mmss": f"00:{2 * index + 2:02}",
        "energy_level": 1 if index == 6 else (10 if index == 10 else 5),
        "vocal_presence": "instrumental" if index in (0, 11) else "lead_with_backing",
        "arrangement_shift": f"layer change {index:02}", "instrument_delta": f"texture {index:02}",
        "chords_feel": "suspended warmth", "transition_sfx": "tape hush",
        "groove_en": "staggered cross stick" if index == 6 else "light swing",
        "timbre_en": f"brushed bell {index:02}",
        "vocal_layers_en": "airy unison doubles" if index == 6 else "unknown",
        "space_en": "tight tiled room" if index == 6 else "wide hall",
    }


labels = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Interlude',
          'Verse', 'Chorus', 'Bridge', 'Breakdown', 'Final Chorus', 'Outro']
if free:
    labels = labels[:7]+['Outro']
observations = {
    "track_overview": {
        "time_signature": "6/8", "estimated_bpm": 93, "estimated_key": "D minor",
        "genre_primary": "chamber soul", "instrumental": False, "vocal_gender_and_style": "smoky alto",
        "tempo_confidence": "high", "key_confidence": "high", "genre_confidence": "high",
        "confidence": "high", "evidence": "consistent pulse",
    },
    "sections": [section(i, label) for i, label in enumerate(labels)],
    "instrumentation": {
        "core_instruments": [{"name_en": "bass clarinet", "role": "lead_melody",
                              "playing_style": "feathered tonguing", "timbre_note": "reed edge",
                              "active_sections": ["Verse", "Bridge"]}],
        "percussion_groove": "muted rim pulse", "bass_behavior": "short felt bass",
        "mix_and_space_impression": "narrow center",
    },
    "emotion_arc": {"overall_mood_en": "wistful", "climax_mmss": "00:20"},
    "lyric_blueprint": {"rhyme_pattern_overall": "free"},
    "suno_export": {"style_long": "chamber soul, smoky alto"},
}
if free:
    observations["sections"][-1].update(end_mmss='00:24', vocal_presence='instrumental')
markers = [s["timbre_en"] for s in observations["sections"]] + [
    "staggered cross stick", "airy unison doubles", "tight tiled room",
    "suspended warmth", "tape hush", "bass clarinet",
]
secret = "test-secret-never-export-pro55"
private_note = "internal-audio-note-pro55"
root = pathlib.Path(__file__).resolve().parent
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(
    http.server.SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()

with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
    # No music or real account is needed. The waveform tests only the upload plumbing.
    wav_path = pathlib.Path(d) / "noise.wav"
    with wave.open(str(wav_path), "wb") as w:
        w.setparams((1, 2, 16000, 0, "NONE", ""))
        w.writeframes(random.Random(55).randbytes(24 * 32000))
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(service_workers="block")
    errors, calls = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}})")
    page.set_default_timeout(8500)
    local = f"http://127.0.0.1:{server.server_port}/"

    def route(r):
        if r.request.url.startswith(local):
            return r.continue_()
        if "/v1beta/models/" not in r.request.url:
            return r.abort()
        if r.request.method == "OPTIONS":
            return r.fulfill(status=204, headers={"access-control-allow-origin": "*",
                                                "access-control-allow-headers": "*",
                                                "access-control-allow-methods": "POST"})
        req = r.request.post_data_json
        if free:
            assert req["generationConfig"]["maxOutputTokens"] == 8192
            assert "timbre_en" in req["systemInstruction"]["parts"][0]["text"]
        calls.append(req["generationConfig"]["responseSchema"])
        response = {"candidates": [{"content": {"parts": [{"text": json.dumps(observations)}]},
                                   "finishReason": "STOP"}],
                    "usageMetadata": {"totalTokenCount": 4532}}
        if "streamGenerateContent" in r.request.url:
            return r.fulfill(content_type="text/event-stream", body="data: " + json.dumps(response) + "\n\n")
        return r.fulfill(json=response)

    def click(selector):
        page.locator(selector).first.evaluate("el=>el.click()")

    def download(selector):
        with page.expect_download() as d:
            click(selector)
        return d.value.path().read_text()

    def report():
        text = download("#downloadJsonBtn")
        assert secret not in text
        return json.loads(text)

    def load(data):
        page.locator("#importJsonFileInput").set_input_files(
            dict(name="report.json", mimeType="application/json", buffer=json.dumps(data).encode()))
        page.wait_for_function("!importJsonFileInput.files.length")
        assert not page.is_visible("#errorBox"), page.inner_text("#errorBox")[:280]

    def includes(text, expected):
        missing = [item for item in expected if item.lower() not in text.lower()]
        assert not missing, ("missing", missing)
        for term in [secret, private_note, "api_tier_context", "quota_budget_note_zh", "totalTokenCount",
                     "private-raw-field", "untrusted-old-reference", "unobserved-fallback-voice"]:
            assert term not in text, term

    def prompts(expected, check_exports=False, match=None):
        for platform in ["chatgpt", "gemini"]:
            page.locator("#sunoPackTargetSelect").evaluate(
                "(e,target)=>{e.value=target;e.dispatchEvent(new Event('change'))}", platform)
            click(f"[data-fidelity-target={platform}]")
            pack = page.input_value("#sunoPackPreviewArea")
            reference = page.text_content("#fidelityPromptOut")
            for text in (pack, reference):
                includes(text, expected)
                if free:
                    assert '免費 Key' in text and '付費 Pro' not in text
                if match:
                    blocks = [json.loads(block.split('\n```', 1)[0])
                              for block in text.split('```json\n')[1:]]
                    assert match in blocks, (platform, "reference and exported report disagree")
            if check_exports:
                page.evaluate("window.copied=null")
                click("#chat55" if platform == "chatgpt" else "#gem55")
                assert page.evaluate("window.copied")==reference
                for button, export, prompt in [
                    ("#copySunoPackBtn", "#downloadSunoPackBtn", pack),
                    ("[data-action=copy-fidelity-prompt]", "[data-action=download-fidelity-prompt]", reference),
                ]:
                    page.evaluate("window.copied=null")
                    click(button)
                    assert page.evaluate("window.copied") == prompt
                    assert download(export) == prompt

    page.route("**/*", route)
    page.goto(local)
    page.wait_for_function("!document.body.inert")
    page.click(f'[data-tier="{tier}"]')
    assert not page.is_checked('#paidFastPrepChk')
    assert page.is_visible('#freeTip57' if free else '#paidTip55')
    page.fill("#apiKeyInput", secret)
    page.locator("#audioFileInput").set_input_files(str(wav_path))
    page.wait_for_function('stopScan.classList.contains("hidden")', timeout=25000)
    page.evaluate("userNotesInput.value='" + private_note + "'")
    page.select_option("#scopeSelect", "full_track")
    page.select_option("#mode51", "1")
    page.select_option("#goal53", index=0)
    page.click("#analyzeBtn")
    page.wait_for_selector("#audit51", state="attached")
    assert len(calls) == 1, len(calls)
    props = calls[0]["properties"]["sections"]["items"]["properties"]
    assert {"groove_en", "timbre_en", "vocal_layers_en", "space_en"} <= props.keys(), list(props)
    original = report()
    assert original["analysis51"]["freeDetailVersion" if free else "proDetailVersion"] == 1
    assert "core_instruments" in original["analysis51"]["observed"]["instrumentation"]
    assert original["api_tier_context"]["user_api_tier"] == tier
    assert len(original["sections"]) == len(labels)
    reference = original["suno_reference"]
    assert len(reference["sections"]) == len(labels)
    assert reference["track"] and reference["instruments"]
    includes(json.dumps(reference), markers)
    click('#open56')
    assert '同檔 Gemini' in page.inner_text('#note56')
    includes(page.input_value('#prompt56'), markers)
    assert secret not in page.input_value('#prompt56')
    assert not page.is_visible('#bench56 table')
    click('#open56')
    tags = original["suno_export"]["metatag_template"]
    includes(tags, [s["timbre_en"] for s in observations["sections"]])
    assert tags.endswith("[End]")
    includes(original["suno_export"]["style_long"], ["bass clarinet", "feathered tonguing", "muted rim pulse"])
    prompts(markers, check_exports=True, match=reference)
    assert json.loads(download("#json55"))==original
    click('[data-view=suno]')
    click('[data-sub54=quick]')
    assert page.is_visible('#proCard55') and page.input_value('#w53style')==original['suno_export']['style_long']
    for width in [320,390,1366]:
        page.set_viewport_size({'width':width,'height':870})
        assert page.evaluate('work53.scrollWidth<=work53.clientWidth+2')
    assert ('免費 Key' if free else '付費 Pro') in page.inner_text('#refTitle57')
    if free: page.wait_for_function("!analyzeBtn.disabled", timeout=17000)
    click("#analyzeBtn")
    cached = report()
    assert cached["analysis51"]["cached"] and cached["suno_reference"] == reference
    print("PASS "+tier+" schema, full quiet section, JSON, both platforms, copies and downloads")

    page.evaluate("reviewBox.open=true;editTempo.value='137';editKey.value='F major';applyReview.click()")
    corrected = report()
    track = corrected["suno_reference"]["track"]
    assert track["estimated_bpm"] == 137 and track["estimated_key"] == "F major", track
    prompts(markers + ["137", "F major"], match=corrected["suno_reference"])
    click("#undoReview")
    assert report()["suno_reference"]["track"] == reference["track"]
    print("PASS corrected tempo and key, undo preserves observations")

    # An imported report must be the source of truth. Drop stale derived text, retain real observations.
    imported = copy.deepcopy(original)
    imported["suno_reference"] = {"sections": [{"timbre_en": "untrusted-old-reference"}]}
    imported["api_tier_context"]["selected_model_id"] = "private-raw-field"
    imported["instrumentation"]["vocal_register_shift"] = "unobserved-fallback-voice"
    assert "vocal_register_shift" not in imported["analysis51"]["observed"]["instrumentation"]
    load(imported)
    prompts(markers)
    includes(json.dumps(report()["suno_reference"]), markers)
    page.evaluate("partPicker.selectedIndex=6;partStart.value='13';partEnd.value='14';savePart.click()")
    part = report()["suno_reference"]["sections"][6]
    assert part["start_sec"] == 13 and part["timing_edited"]
    prompts(markers)

    # An excerpt must not be mistaken for the end of the song. Remove singing from an instrumental.
    excerpt = copy.deepcopy(original)
    excerpt["api_tier_context"]["audio_scope_strategy"] = "sliced_highlight_segment"
    excerpt["analysis51"]["coverage"] = [[12, 14]]
    excerpt["sections"] = excerpt["sections"][6:7]
    excerpt["track_overview"]["instrumental"] = True
    load(excerpt)
    partial = report()
    assert partial["suno_reference"]["coverage"]["excerpt"]
    assert "[End]" not in partial["suno_export"]["metatag_template"]
    prompts(["brushed bell 06", "staggered cross stick"])
    for text in [page.input_value("#sunoPackPreviewArea"), page.text_content("#fidelityPromptOut"),
                 json.dumps(partial["suno_reference"])]:
        for absent in ("smoky alto", "airy unison doubles", "brushed bell 11"):
            assert absent not in text, absent
    print("PASS instrumental and partial scope")

    # A report from before the new compact profile can have more than 12 sections.
    legacy = {"api_tier_context": {"user_api_tier": tier},
              "track_overview": {"duration_sec": 36, "genre_primary": "chamber soul"},
              "sections": [dict(label="Verse", energy_level=2, start_sec=2*i, end_sec=2*i+2,
                                arrangement_shift=f"archived layer {i:02}") for i in range(18)]}
    load(legacy)
    old_markers = [s["arrangement_shift"] for s in legacy["sections"]]
    prompts(old_markers)
    rebuilt = report()["suno_reference"]
    assert len(rebuilt["sections"]) == 18
    assert not rebuilt["track"].get("estimated_bpm") and not rebuilt["track"].get("estimated_key")
    for text in [page.input_value("#sunoPackPreviewArea"), page.text_content("#fidelityPromptOut")]:
        for absent in ("brushed bell", "bass clarinet", "120 BPM", "C major"):
            assert absent.lower() not in text.lower(), absent
    assert not errors, errors
    assert len(calls) == 1, len(calls)
    print("PASS stale reference ignored, 18 legacy sections, no invented defaults, one mock request")
    browser.close()
server.shutdown()
