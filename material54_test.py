"""Offline material notebook round-trip, privacy, paste and instrumental tests."""
import functools, http.server, json, pathlib, shutil, threading
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0),
    functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    p = b.new_page()
    errors = []
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.route('https://**/*',lambda r:r.abort())
    p.set_default_timeout(5000)
    p.goto(f'http://127.0.0.1:{server.server_port}/')
    p.wait_for_function("!document.body.inert")
    ev=p.evaluate
    ev("loadDemoBtn.click()")
    p.click('[data-view=suno]')
    ev("""()=>{
        notebookDetails.open=true;nbAlchemyDetails.open=true;
        nbContentInput.value="new_uncommitted";nbContentInput.dispatchEvent(new Event('input'));
        nbAlchemyTogglePromptBtn.click();
    }""")
    assert ev("!nbSourceList.querySelector('[data-nb-toggle]') && !nbAlchemyPromptPreviewArea.value")
    ev('once54.click()')
    assert ev("nbAlchemyPromptPreviewArea.value.includes('new_uncommitted') && !nbSourceList.querySelector('[data-nb-toggle]')")
    ev("once54.click();nbContentInput.value='x'.repeat(40000)+'END';split54.click()")
    assert ev("nbSourceList.querySelectorAll('[data-nb-toggle]').length===2")
    p.locator('#nbFileInput').set_input_files(dict(name='safe.pdf',mimeType='application/pdf',buffer=b'dummy'))
    p.wait_for_function("nbSourceList.querySelectorAll('[data-nb-toggle]').length===3")
    ev("nbSourceList.querySelector('[data-nb-toggle]').click()")
    def backup():
        with p.expect_download() as d:
            ev("nbExportJsonBtn.click()")
        return json.loads(d.value.path().read_text())
    def restore(obj):
        p.locator('#nbImportJsonInput').set_input_files(dict(name='cards.json',mimeType='application/json',buffer=json.dumps(obj).encode()))
        p.wait_for_function("!nbImportJsonInput.files.length")
    cards=backup()
    assert ''.join(c['content'] for c in cards['sources'])=='x'*40000+'END'
    assert not cards['sources'][0]['enabled']
    assert ev("nbAlchemyPromptPreviewArea.value.includes('safe.pdf')")
    ev('nbClearAllBtn.click()')
    assert ev("!nbAlchemyPromptPreviewArea.value && nbAlchemyDownloadPromptBtn.disabled")
    ev("undoMaterial54.click()")
    assert backup()['sources']==cards['sources']
    ev('nbClearAllBtn.click()')
    restore(cards)
    assert backup()['sources']==cards['sources']
    restore(dict(version=1,sources=[dict(content='valid'),dict(content=99)]))
    assert backup()['sources']==cards['sources']
    ev("""()=>{
        sunoPackClicheInput.value='';sunoPackClicheInput.dispatchEvent(new Event('input'));
        sunoPackLangSelect.value='instrumental';sunoPackLangSelect.dispatchEvent(new Event('change'));
    }""")
    assert ev("!nbAlchemyPromptPreviewArea.value.includes('繁體華語') && !nbAlchemyPromptPreviewArea.value.includes('星辰大海') && sunoPackAttachChecklist.classList.contains('hidden')")
    ev("""()=>{
      document.addEventListener('four54',e=>{window.received=e.detail;e.stopImmediatePropagation()},true);
      nbAlchemyPasteInput.value='【原創歌名】TEST_TITLE\\n【Suno Styles】STYLE_TEST\\n【Suno Exclude Styles】EXCLUDE_TEST\\n【完整歌詞】\\n[End]';nbAlchemyApplyPasteBtn.click();
      applyFourMaterial54.click();
    }""")
    assert ev('received')==dict(title="TEST_TITLE",style="STYLE_TEST",exclude="EXCLUDE_TEST",words="[End]")
    ev("""()=>{
      nbAlchemyPasteInput.value=JSON.stringify({styles:'another',exclude_styles:'omit'});nbAlchemyApplyPasteBtn.click();
      applyFourMaterial54.click()
    }""")
    assert ev("received")==dict(style='another',exclude='omit')
    assert not errors,errors
    print('PASS')
