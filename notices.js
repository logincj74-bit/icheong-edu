const labels = {draft:'초안', published:'게시 중', trashed:'휴지통'};
const failure = error => error?.code === '22023' && error.message === 'notice_trashed'
  ? '휴지통으로 이동한 공지입니다. 먼저 초안으로 복원한 뒤 수정하세요.'
  : ({
  '42501':'공지 관리 권한을 확인해 주세요.',
  '22023':'공지 상태가 바뀌었거나 요청 형식이 올바르지 않습니다. 목록을 다시 조회하세요.',
  '23514':'제목은 1~120자, 본문은 1~10000자로 입력하세요.',
  'P0002':'공지를 찾을 수 없습니다. 목록을 다시 조회하세요.',
  '40001':'다른 기기에서 공지가 변경됐습니다. 작성 내용을 복사해 둔 뒤 목록을 다시 조회하세요.',
  'PGRST202':'공지 관리 기능을 준비 중입니다.'
}[error?.code] || '요청을 처리하지 못했습니다. 잠시 후 다시 시도하세요.');
const dateText = value => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString('ko-KR', {timeZone:'Asia/Seoul'}) : '';

export function setupNotices(db, el) {
  const publicList = el('noticeList'), publicStatus = el('noticePublicStatus');
  const more = el('noticeMore'), panel = el('noticeAdmin');
  const list = el('noticeAdminList'), status = el('noticeAdminStatus');
  const form = el('noticeForm'), title = el('noticeTitle'), body = el('noticeBody');
  const pinned = el('noticePinned'), state = el('noticeState');
  let owner = null, epoch = 0, request = 0, operation = null, edit = null;
  let offset = 0, publicOffset = 0, publicLoading = false, publicRefreshPending = false;

  async function loadPublic(reset = false) {
    if (publicLoading) {if (reset) publicRefreshPending = true; return;}
    publicLoading = true;
    more.disabled = true;
    publicStatus.textContent = '공지를 불러오는 중입니다.';
    try {
      const result = await db.rpc('edu_public_list_notices', {p_limit:3, p_offset:reset ? 0 : publicOffset});
      if (result.error) throw result.error;
      const records = result.data?.records ?? [];
      if (reset) {publicList.replaceChildren(); publicOffset = 0;}
      for (const record of records) {
        if (publicList.querySelector('[data-notice-id="' + record.id + '"]')) continue;
        const item = document.createElement('details'), heading = document.createElement('summary');
        item.dataset.noticeId = record.id;
        heading.textContent = (record.is_pinned ? '중요 · ' : '') + record.title;
        const time = document.createElement('p'), content = document.createElement('p');
        time.className = 'notice-date';
        time.textContent = '게시 ' + dateText(record.published_at);
        content.className = 'notice-body';
        content.textContent = record.body;
        item.append(heading, time, content);
        publicList.append(item);
      }
      publicOffset += records.length;
      more.hidden = !result.data?.has_more;
      publicStatus.textContent = publicList.children.length ? '' : '게시된 공지가 아직 없습니다.';
    } catch (error) {
      if (!publicList.children.length) more.hidden = true;
      publicStatus.textContent = error.code === 'PGRST202' ? '공지 게시 기능을 준비 중입니다.' : '공지를 불러오지 못했습니다. 다시 조회해 주세요.';
    } finally {publicLoading = false; more.disabled = false; if (publicRefreshPending) {publicRefreshPending = false; void loadPublic(true);}}
  }

  function closeEditor() {
    edit = null;
    form.reset();
    form.hidden = true;
    el('noticeFormStatus').textContent = '';
  }

  function openEditor(record = null) {
    if (operation) return;
    edit = record;
    title.value = record?.title ?? '';
    body.value = record?.body ?? '';
    pinned.checked = !!record?.is_pinned;
    el('noticeFormHeading').textContent = record ? '공지 수정' : '새 공지';
    el('noticeEditWarning').textContent = record?.state === 'published'
      ? '게시 중인 공지를 수정·저장하면 공개가 취소됩니다. 검토 후 다시 게시하세요.'
      : '초안 저장만으로는 공개되지 않습니다. 검토 후 목록에서 게시하세요.';
    el('noticeFormStatus').textContent = '';
    form.hidden = false;
    preview();
    title.focus();
  }

  function busy(value) {
    panel.querySelectorAll('input,textarea,select,button').forEach(control => {control.disabled = value;});
  }

  async function loadAdmin() {
    const current = ++request, account = owner, selected = state.value;
    list.replaceChildren();
    el('noticePrevious').hidden = el('noticeNext').hidden = el('noticeEmptyTrash').hidden = true;
    status.textContent = '관리 공지를 불러오는 중입니다.';
    try {
      const result = await db.rpc('edu_admin_list_notices', {p_state:selected, p_limit:20, p_offset:offset});
      if (current !== request || account !== owner) return false;
      if (result.error) throw result.error;
      for (const record of result.data?.records ?? []) {
        const item = document.createElement('li'), heading = document.createElement('strong');
        heading.textContent = (record.is_pinned ? '중요 · ' : '') + record.title;
        const info = document.createElement('p');
        info.textContent = labels[record.state] + ' · 수정 ' + dateText(record.updated_at);
        item.append(heading, info);
        const actions = record.state === 'trashed' ? [['restore','초안으로 복원'], ['delete','영구 삭제']] : [
          ['edit','공지 수정'], [record.state === 'published' ? 'unpublish' : 'publish', record.state === 'published' ? '게시 취소' : '게시'], ['trash','공지 휴지통으로 이동']
        ];
        for (const [action, text] of actions) {
          const button = document.createElement('button');
          button.type = 'button'; button.textContent = text; button.className = 'alt';
          button.onclick = () => {
            if (operation || current !== request) return;
            if (action === 'edit') return openEditor(record);
            if (action === 'delete') {
              if (confirm('이 공지를 영구 삭제할까요? 삭제하면 되살릴 수 없습니다.') && confirm('정말 영구 삭제합니다. 계속할까요?'))
                return perform('edu_admin_delete_notice', {p_id:record.id, p_expected_version:record.version}, 'delete');
              return;
            }
            const prompts = {
              publish:'이 공지를 게시할까요? 로그인하지 않은 방문자도 제목과 본문을 볼 수 있습니다. 학생 개인정보가 없는지 확인해 주세요.',
              unpublish:'게시를 취소하고 초안으로 보관할까요?',
              trash:'공지를 휴지통으로 이동할까요? 공개 화면에서는 사라집니다.',
              restore:'초안으로 복원할까요? 자동으로 게시되지는 않습니다.'
            };
            if (confirm(prompts[action])) return perform('edu_admin_notice_action', {
              p_id:record.id, p_action:action, p_expected_version:record.version
            }, action);
          };
          item.append(button);
        }
        list.append(item);
      }
      el('noticeEmptyTrash').hidden = !(selected === 'trashed' && list.children.length);
      el('noticePrevious').hidden = offset === 0;
      el('noticeNext').hidden = !result.data?.has_more;
      status.textContent = list.children.length ? '' : '이 상태의 공지가 없습니다.';
      return true;
    } catch (error) {
      if (current === request && account === owner) status.textContent = failure(error);
      return false;
    }
  }

  async function perform(rpc, args, action) {
    if (operation || !owner) return;
    const token = {}, account = owner, current = epoch;
    operation = token;
    busy(true);
    const output = action === 'save' ? el('noticeFormStatus') : status;
    output.textContent = '처리 중입니다.';
    try {
      const result = await db.rpc(rpc, args);
      if (current !== epoch || account !== owner || operation !== token) return;
      if (result.error) throw result.error;
      if (result.data?.status !== 'ok') throw new Error('invalid response');
      window.EduDrafts?.saved(form);
      closeEditor();
      if (action === 'save' || action === 'unpublish' || action === 'restore') state.value = 'draft';
      if (action === 'publish') state.value = 'published';
      if (action === 'savePublish') {
        const rec = result.data.record;
        const pub = await db.rpc('edu_admin_notice_action', {p_id:rec.id, p_action:'publish', p_expected_version:rec.version});
        if (current !== epoch || account !== owner || operation !== token) return;
        if (pub.error) {state.value = 'draft'; throw pub.error;}
        state.value = 'published';
      }
      offset = 0;
      const loaded = await loadAdmin();
      if (current !== epoch || account !== owner || operation !== token) return;
      if (loaded) status.textContent = {
        save:'초안을 저장했습니다. 아직 공개되지 않았습니다.', publish:'공지를 게시했습니다.',
        unpublish:'게시를 취소했습니다.', trash:'공지 휴지통으로 이동했습니다.', restore:'초안으로 복원했습니다. 아직 공개되지 않았습니다.',
        delete:'공지를 영구 삭제했습니다.', empty:'휴지통을 비웠습니다.', savePublish:'공지를 저장하고 게시했습니다.'
      }[action];
      await loadPublic(true);
    } catch (error) {
      if (current === epoch && account === owner && operation === token) output.textContent = failure(error);
    } finally {
      if (operation === token) {operation = null; busy(false);}
    }
  }

  function preview() {
    el('noticePreviewTitle').textContent = title.value;
    el('noticePreviewBody').textContent = body.value;
  }
  title.oninput = body.oninput = preview;
  form.onsubmit = event => {
    event.preventDefault();
    const publishNow = event.submitter?.id === 'noticeSavePublish';
    if (publishNow && !confirm('저장하고 바로 게시할까요? 로그인하지 않은 방문자도 볼 수 있습니다. 학생 개인정보가 없는지 확인해 주세요.')) return;
    if (!form.reportValidity() || operation) return;
    if (!title.value.trim() || !body.value.trim()) {
      el('noticeFormStatus').textContent = '제목과 본문을 입력하세요.'; return;
    }
    return perform('edu_admin_save_notice', {
      p_id:edit?.id ?? null, p_title:title.value.trim(), p_body:body.value.trim(),
      p_is_pinned:pinned.checked, p_expected_version:edit?.version ?? null
    }, publishNow ? 'savePublish' : 'save');
  };
  more.onclick = () => loadPublic();
  el('noticePublicReload').onclick = () => loadPublic(true);
  el('noticeNew').onclick = () => openEditor();
  el('noticeEmptyTrash').onclick = () => {
    if (operation) return;
    if (confirm('휴지통의 공지를 모두 영구 삭제할까요? 삭제하면 되살릴 수 없습니다.') && confirm('정말 휴지통을 비웁니다. 계속할까요?'))
      return perform('edu_admin_empty_notice_trash', {}, 'empty');
  };
  el('noticeCancel').onclick = () => {if (!operation) closeEditor();};
  state.onchange = () => {if (!operation) {offset = 0; return loadAdmin();}};
  el('noticeAdminReload').onclick = () => {if (!operation) {offset = 0; return loadAdmin();}};
  el('noticePrevious').onclick = () => {if (!operation) {offset = Math.max(0, offset-20); return loadAdmin();}};
  el('noticeNext').onclick = () => {if (!operation) {offset += 20; return loadAdmin();}};
  void loadPublic(true);

  return async user => {
    const account = user?.id ?? null;
    if (account === owner) return;
    owner = account;
    const current = ++epoch;
    ++request;
    operation = null;
    busy(false);
    closeEditor();
    panel.hidden = true;
    list.replaceChildren(); status.textContent = '';
    offset = 0; state.value = 'draft';
    if (!account) return;
    try {
      const result = await db.rpc('edu_admin_context');
      if (current !== epoch || owner !== account || result.error || result.data?.is_admin !== true) return;
      panel.hidden = false;
      await loadAdmin();
    } catch {if (current === epoch) panel.hidden = true;}
  };
}
