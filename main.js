
const { Plugin, PluginSettingTab, Setting, ItemView, TFile, TFolder, normalizePath, Notice, setIcon, Menu, Modal, MarkdownRenderer, Platform } = require('obsidian');

/* Atrium — Obsidian 工作台
 * Author: 池外 ChiWai
 * Copyright (c) 2026 池外 ChiWai
 * Licensed under PolyForm Noncommercial License 1.0.0.
 * 禁止出售、收费分发或用于商业盈利；许可全文见 LICENSE。
 */

class AtriumTitleModal extends Modal {
  constructor(app, title, placeholder, initialValue = '') {
    super(app);
    this.modalTitle = title;
    this.placeholder = placeholder;
    this.initialValue = initialValue;
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }

  onOpen() {
    this.modalEl.addClass('atrium-title-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText(this.modalTitle);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-title-modal');

    const input = contentEl.createEl('input', {
      type: 'text',
      cls: 'atrium-modal-text-input'
    });
    input.placeholder = this.placeholder || '';
    input.value = this.initialValue || '';

    const buttons = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    const cancel = buttons.createEl('button', { text: '取消' });
    const ok = buttons.createEl('button', { text: '创建', cls: 'mod-cta' });

    const submit = () => {
      const value = input.value.trim();
      if (!value) return;
      this.done = true;
      this.resolve(value);
      this.close();
    };

    cancel.addEventListener('click', () => {
      this.done = true;
      this.resolve(null);
      this.close();
    });
    ok.addEventListener('click', submit);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        this.done = true;
        this.resolve(null);
        this.close();
      }
    });

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  }

  onClose() {
    if (!this.done) {
      this.done = true;
      this.resolve(null);
    }
    this.contentEl.empty();
  }
}


class AtriumGoalEditModal extends Modal {
  constructor(app, plugin, todo) {
    super(app);
    this.plugin = plugin;
    this.todo = todo || {};
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }

  onOpen() {
    this.modalEl.addClass('atrium-goal-edit-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText('编辑目标');
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-goal-edit-modal');

    contentEl.createEl('label', { text: '目标内容' });
    const title = contentEl.createEl('input', { type: 'text', cls: 'atrium-modal-text-input' });
    title.value = this.todo.text || '';
    title.setAttribute('aria-label', '目标内容');

    contentEl.createEl('label', { text: '日期与提醒时间（可选）' });
    const dueHost = contentEl.createDiv({ cls: 'atrium-modal-date-host' });
    const dueField = this.plugin.createDateTimeField(dueHost, this.todo.dueAt ? { dueAt: this.todo.dueAt, remind: this.todo.remind !== false } : null);

    contentEl.createDiv({
      cls: 'atrium-modal-hint',
      text: '不设置时间则目标长期保留。到期未完成会标记为逾期；Obsidian 正在运行时会尝试发送 Windows 系统通知并播放提示音。'
    });

    const buttons = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    const cancel = buttons.createEl('button', { text: '取消' });
    const save = buttons.createEl('button', { text: '保存', cls: 'mod-cta' });

    const finish = value => {
      if (this.done) return;
      this.done = true;
      this.resolve(value);
      this.close();
    };
    const submit = () => {
      const text = title.value.trim();
      if (!text) return;
      finish({ text, dueAt: dueField.getValue() });
    };
    cancel.addEventListener('click', () => finish(null));
    save.addEventListener('click', submit);
    title.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
    });
    window.setTimeout(() => { title.focus(); title.select(); }, 30);
  }

  onClose() {
    if (!this.done) { this.done = true; this.resolve(null); }
    this.contentEl.empty();
  }
}

class AtriumConfirmModal extends Modal {
  constructor(app, title, message, confirmText = '永久删除') {
    super(app);
    this.titleText = title;
    this.message = message;
    this.confirmText = confirmText;
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }
  onOpen() {
    this.modalEl.addClass('atrium-confirm-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText(this.titleText);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-confirm-modal');
    contentEl.createDiv({ cls: 'atrium-modal-hint', text: this.message });
    const actions = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    const cancel = actions.createEl('button', { text: '取消' });
    const ok = actions.createEl('button', { text: this.confirmText, cls: 'mod-warning' });
    cancel.addEventListener('click', () => { this.done = true; this.resolve(false); this.close(); });
    ok.addEventListener('click', () => { this.done = true; this.resolve(true); this.close(); });
  }
  onClose() {
    if (!this.done) { this.done = true; this.resolve(false); }
    this.contentEl.empty();
  }
}

class AtriumGoalHistoryModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.tab = 'completed';
  }

  async onOpen() {
    this.modalEl.addClass('atrium-goal-history-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText('计划记录');
    await this.render();
  }

  async render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-goal-history-modal');
    contentEl.createDiv({
      cls: 'atrium-modal-hint',
      text: '已完成计划与主动移除的计划分开管理。只有“永久删除”才会真正从记录中清除。'
    });

    const state = await this.plugin.getTodayState();
    const completed = (state.history || []).filter(x => x.archiveReason === 'completed')
      .sort((a,b) => String(b.completedAt || b.archivedAt || '').localeCompare(String(a.completedAt || a.archivedAt || '')));
    const removed = (state.history || []).filter(x => x.archiveReason !== 'completed')
      .sort((a,b) => String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')));

    const tabs = contentEl.createDiv({ cls: 'atrium-history-tabs' });
    const completeTab = tabs.createEl('button', { text: `近期完成 ${completed.length}`, cls: this.tab === 'completed' ? 'is-active' : '' });
    const trashTab = tabs.createEl('button', { text: `回收站 ${removed.length}`, cls: this.tab === 'removed' ? 'is-active' : '' });
    completeTab.addEventListener('click', async () => { this.tab = 'completed'; await this.render(); });
    trashTab.addEventListener('click', async () => { this.tab = 'removed'; await this.render(); });

    const data = this.tab === 'completed' ? completed : removed;
    if (!data.length) {
      contentEl.createDiv({ cls: 'atrium-history-empty', text: this.tab === 'completed' ? '还没有近期完成的计划。' : '回收站是空的。' });
      return;
    }

    const list = contentEl.createDiv({ cls: 'atrium-history-list' });
    for (const item of data) {
      const row = list.createDiv({ cls: 'atrium-history-row' });
      const body = row.createDiv({ cls: 'atrium-history-body' });
      body.createDiv({ cls: 'atrium-history-title', text: item.text });
      const bits = [];
      if (item.archiveReason === 'completed') {
        if (item.completedAt) bits.push(`完成 ${this.plugin.formatGoalDateTime(item.completedAt)}`);
      } else if (item.archivedAt) bits.push(`移除 ${this.plugin.formatGoalDateTime(item.archivedAt)}`);
      if (item.dueAt) bits.push(`原计划 ${this.plugin.formatGoalDue(item)}`);
      body.createDiv({ cls: 'atrium-history-meta', text: bits.join(' · ') || '无时间信息' });

      const actions = row.createDiv({ cls: 'atrium-history-actions' });
      const restore = actions.createEl('button', { cls: 'atrium-history-restore', attr: { type: 'button', 'aria-label': `恢复目标：${item.text}` } });
      setIcon(restore, 'rotate-ccw');
      restore.createSpan({ text: '恢复' });
      restore.addEventListener('click', async () => {
        if (await this.plugin.restoreGoalFromHistory(item.historyId)) await this.render();
      });

      const del = actions.createEl('button', { cls: 'atrium-history-delete', attr: { type: 'button', 'aria-label': `永久删除：${item.text}` } });
      setIcon(del, 'trash-2');
      del.createSpan({ text: '永久删除' });
      del.addEventListener('click', async () => {
        const confirm = new AtriumConfirmModal(this.app, '永久删除这条记录？', `“${item.text}”删除后无法从计划记录恢复。`);
        confirm.open();
        if (await confirm.promise) {
          if (await this.plugin.permanentlyDeleteHistoryItem(item.historyId)) await this.render();
        }
      });
    }
  }
}

// 目录结构的单一事实来源。改库结构只需改这里，不要把路径字面量散在方法里。
// 注意：settings 里对应的字段仍可覆盖（见 onload 的 Object.assign 默认值），
// 已有的 data.json 不受影响。
const PATHS = Object.freeze({
  studio: '00-工作室',
  home: '00-工作室/Home.md',
  todayTarget: '00-工作室/今日目标.md',
  howTo: '00-工作室/怎么用.md',
  cleanReport: '00-工作室/附件清理报告.md',
  templates: '模板',
  diary: '日记',
  inbox: '收件箱',
  attachments: '▷附件',
  sharedAttachments: '_共享',
  exports: '_导出',
  moduleExports: '_模块导出',
  keptAttachments: '_保留的共享附件',
});

// 旧版默认路径：首次升级时如果用户没有改过路径，自动把旧目录迁到新默认目录。
const ATRIUM_LEGACY_PATHS = Object.freeze({
  studio: 'Atrium',
  home: 'Atrium/工作台.md',
  todayTarget: 'Atrium/今日目标.md',
  howTo: 'Atrium/怎么用.md',
  cleanReport: 'Atrium/附件清理报告.md',
  attachments: '附件',
});

// 首页四块的固定类型与默认名称。设置里只能改名、显隐、排序，不能新增类型。
const ATRIUM_BLOCKS = [
  { id: 'shelf', title: '书架', icon: 'folder' },
  { id: 'goals', title: '目标计划', icon: 'target' },
  { id: 'recent', title: '最近工作', icon: 'history' },
  { id: 'attachments', title: '附件维护', icon: 'paperclip' },
];
const ATRIUM_BLOCK_IDS = ATRIUM_BLOCKS.map(b => b.id);

// 设置页「新建类型」可选的内置图标（均为 Obsidian 内置 Lucide 图标）。
const ATRIUM_NOTE_ICONS = [
  { id: 'file-text', label: '笔记' },
  { id: 'file-pen', label: '文章' },
  { id: 'sparkles', label: '灵感' },
  { id: 'folder-kanban', label: '项目' },
  { id: 'book-open', label: '读书' },
  { id: 'library', label: '资料' },
  { id: 'lightbulb', label: '点子' },
  { id: 'pencil', label: '记录' },
  { id: 'calendar-days', label: '日记' },
  { id: 'target', label: '目标' },
  { id: 'code', label: '代码' },
  { id: 'briefcase', label: '工作' },
  { id: 'graduation-cap', label: '学习' },
  { id: 'star', label: '星标' },
  { id: 'bookmark', label: '收藏' },
  { id: 'heart', label: '喜欢' },
  { id: 'image', label: '图片' },
  { id: 'music', label: '音乐' },
  { id: 'coffee', label: '生活' }
];

// 在办入口可选的图标（同样使用 Obsidian 内置 Lucide 图标）。
const ATRIUM_PORTAL_ICONS = [
  { id: 'inbox', label: '收件箱' },
  { id: 'pencil', label: '记录' },
  { id: 'list-checks', label: '待办' },
  { id: 'refresh-cw', label: '复盘' },
  { id: 'check-circle', label: '完成' },
  { id: 'send', label: '发布' },
  { id: 'target', label: '目标' },
  { id: 'sparkles', label: '灵感' },
  { id: 'lightbulb', label: '点子' },
  { id: 'clock', label: '等待' },
  { id: 'calendar-days', label: '日程' },
  { id: 'folder', label: '文件夹' },
  { id: 'file-text', label: '笔记' },
  { id: 'archive', label: '归档' },
  { id: 'star', label: '星标' },
  { id: 'bookmark', label: '收藏' },
  { id: 'heart', label: '喜欢' },
  { id: 'briefcase', label: '工作' },
  { id: 'book-open', label: '阅读' },
  { id: 'code', label: '代码' },
  { id: 'coffee', label: '生活' },
  { id: 'flag', label: '标记' },
  { id: 'pin', label: '置顶' },
  { id: 'layers', label: '分类' }
];

// 设置页「路径」每一项：直接填写库内路径，和 Obsidian 原生模板设置一致。
const ATRIUM_PATH_META = [
  { key: 'home', name: '工作台笔记', def: PATHS.home, desc: '打开工作台时显示的笔记路径。' },
  { key: 'templatesFolder', name: '模板文件夹', def: PATHS.templates, desc: '存放 Markdown 模板的文件夹路径。' },
  { key: 'dailyFolder', name: '日记文件夹', def: PATHS.diary, desc: '「今日日记」保存到这里（YYYY-MM-DD.md）。' },
  { key: 'attachmentRoot', name: '附件根目录', def: PATHS.attachments, desc: '图片、PDF 等附件的归档根目录。' }
];

module.exports = class AtriumPlugin extends Plugin {
  async onload() {
    const pluginDir = this.pluginDataDir();
    const defaults = {
      home: PATHS.home,
      inboxFolder: PATHS.inbox,
      attachmentRoot: PATHS.attachments,
      dailyFolder: PATHS.diary,
      templatesFolder: PATHS.templates,
      todayTargetFile: PATHS.todayTarget,
      todayTargetStatePath: `${pluginDir}/today-targets.json`,
      todayTargetBackupPath: `${pluginDir}/today-targets.backup.json`,
      homeBackgroundPath: '',
      homeBackgroundCrop: null,
      homeHeroTone: 'light',
      openHomeOnStartup: true,
      autoFileAttachments: true,
      autoCleanOrphansOnNoteDelete: true,
      systemGoalNotifications: true,
      goalReminderSound: true,
      areaNotes: {},
      kicker: 'ATRIUM',
      title: '工作台',
      entrances: null,
      blocks: ATRIUM_BLOCKS.map(b => ({ id: b.id, title: b.title, enabled: true })),
      hiddenFolders: [],
      noteTypes: [],
      homeInitialized: false
    };
    const raw = await this.loadData() || {};
    const migrated = await this.migrateLegacyDefaults(raw).catch(e => {
      console.warn('Atrium: legacy layout migration failed', e);
      return false;
    });
    this.settings = Object.assign(defaults, raw);
    this.sanitizeAtriumSettings(this.settings);
    if (migrated) await this.saveData(this.settings);
    this.applyInternalNavVisibility();
    this.register(() => {
      const style = document.getElementById('atrium-internal-nav-style');
      if (style) style.remove();
    });
    this.addSettingTab(new AtriumSettingTab(this.app, this));
    register(this);

    this.registerEvent(this.app.workspace.on('file-open', file => {
      if (file && file.path === this.settings.home) {
        window.setTimeout(() => { this.forceHomePreview().catch(() => {}); }, 40);
      }
      this.decorateMarkdownViews();
      // 同一标签换文件时视图的 file 字段可能晚一拍才更新，再追一次确保旧背景被撤掉。
      window.queueMicrotask(() => this.decorateMarkdownViews());
    }));

    this.installTitleFlashGuard();
    this.installHeroBoxRefresh();

    this.registerEvent(this.app.metadataCache.on('deleted', file => {
      if (!this.settings.autoCleanOrphansOnNoteDelete || this._rehouseRunning) return;
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      const targets = Object.keys(this.app.metadataCache.resolvedLinks?.[file.path] || {});
      if (targets.length) this.trashUniqueAttachments(file.path, targets).catch(console.error);
    }));

    this.registerEvent(this.app.workspace.on('layout-change', () => {
      this.decorateMarkdownViews();
      this.scheduleHomeVideoResume();
      // 切回某个页时补一次背景对齐：另一页换背景时本页可能在后台标签页，
      // 隐藏状态下量不到尺寸，视频裁切会停在旧值。
      window.setTimeout(() => {
        try { this.syncStaleHeroSurfaces(); } catch (_) {}
      }, 80);
    }));

    const scheduleDynamicRefresh = (kind = 'content') => {
      this._attachmentReferenceRevision = (this._attachmentReferenceRevision || 0) + 1;
      this.scheduleDynamicRefresh(kind);
    };
    this._attachmentDirtyNotes = new Set();
    this.registerEvent(this.app.metadataCache.on('changed', file => {
      this._attachmentDirtyNotes.delete(file);
      scheduleDynamicRefresh('content');
    }));
    this.registerEvent(this.app.vault.on('rename', () => scheduleDynamicRefresh('structure')));
    this.registerEvent(this.app.vault.on('create', file => {
      // 附件插入不属于结构变化，避免每次贴图都重建整张工作台
      const isAttachment = file instanceof TFile && file.path.startsWith(`${this.settings.attachmentRoot || PATHS.attachments}/`);
      scheduleDynamicRefresh(isAttachment ? 'content' : 'structure');
    }));
    this.registerEvent(this.app.vault.on('delete', file => {
      this._attachmentDirtyNotes.delete(file);
      const isAttachment = file instanceof TFile && file.path.startsWith(`${this.settings.attachmentRoot || PATHS.attachments}/`);
      scheduleDynamicRefresh(isAttachment ? 'content' : 'structure');
    }));
    this.registerEvent(this.app.vault.on('modify', file => {
      if (file instanceof TFile && ['md', 'canvas'].includes(file.extension)) {
        if (file.extension === 'md') this._attachmentDirtyNotes.add(file);
        this._attachmentReferenceRevision = (this._attachmentReferenceRevision || 0) + 1;
      }
    }));

    this.registerEvent(this.app.workspace.on('editor-paste', (evt, editor, info) => {
      this.handleAttachmentInput(evt, editor, info, 'paste');
    }));
    this.registerEvent(this.app.workspace.on('editor-drop', (evt, editor, info) => {
      this.handleAttachmentInput(evt, editor, info, 'drop');
    }));

    this.addCommand({ id: 'open-home', name: '打开工作台', callback: () => this.openPath(this.settings.home) });
    this.addCommand({ id: 'new-inspiration', name: '新建灵感', callback: () => this.createInspiration(true) });
    this.addCommand({ id: 'new-article', name: '新建文章', callback: () => this.createFromTemplate('文章', true) });
    this.addCommand({ id: 'new-project', name: '新建项目', callback: () => this.createFromTemplate('项目', true) });
    this.addCommand({ id: 'new-reading', name: '新建读书笔记', callback: () => this.createFromTemplate('读书', true) });
    this.addCommand({ id: 'today-note', name: '打开今日笔记', callback: () => this.openToday() });
    this.addCommand({ id: 'scan-attachments', name: '扫描附件健康状态', callback: () => this.writeAttachmentReport(false, { open: true, notice: '附件扫描完成' }) });
    this.addCommand({ id: 'trash-orphan-attachments', name: '安全清理孤儿附件到 .trash', callback: () => this.writeAttachmentReport(true, { open: true, notice: '孤儿附件已移入 .trash' }) });
    this.addCommand({
      id: 'export-note-zip',
      name: '导出笔记和附件',
      checkCallback: checking => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) this.exportNoteZip(file);
        return true;
      }
    });

    this.registerInterval(window.setInterval(() => { this.checkGoalReminders().catch(e => console.warn('Atrium reminder check failed', e)); }, 60 * 1000));
    window.setTimeout(() => { this.checkGoalReminders().catch(() => {}); }, 1800);

    this.registerMarkdownCodeBlockProcessor('atrium', async (_source, el, ctx) => {
      await this.renderDashboard(el, ctx.sourcePath);
    });

    this.registerMarkdownCodeBlockProcessor('atrium-area', async (source, el) => {
      const slug = String(source || '').trim();
      await this.renderAreaDashboard(el, slug);
    });

    this.app.workspace.onLayoutReady(() => {
      this.startDashboardAutoHeal();
      window.setTimeout(() => { this.bootWorkbench().catch(e => console.warn('Atrium boot failed', e)); }, 0);
    });
  }

  /* ---------------- 目录结构：默认布局与旧默认路径迁移 ---------------- */

  async moveVaultEntry(from, to) {
    const fromPath = normalizePath(String(from || ''));
    const toPath = normalizePath(String(to || ''));
    if (!fromPath || !toPath || fromPath === toPath) return false;
    if (this.app.vault.getAbstractFileByPath(toPath)) return false;
    const src = this.app.vault.getAbstractFileByPath(fromPath);
    if (!src) return false;
    const parent = toPath.split('/').slice(0, -1).join('/');
    if (parent) await this.ensureFolder(parent);
    try {
      // 走 Vault API（而不是 adapter.rename），Obsidian 会同步更新内部链接。
      await this.app.vault.rename(src, toPath);
      return true;
    } catch (e) {
      console.warn(`Atrium: 无法迁移 ${fromPath} → ${toPath}`, e);
      return false;
    }
  }

  // 旧版本默认会生成 Atrium/ 与 附件/。这里仅当用户仍在使用旧默认路径时自动迁移，
  // 用户自己改过的路径一律不动；迁移是幂等的，中断后再次启用会继续补完。
  async migrateLegacyDefaults(raw) {
    if (!raw || typeof raw !== 'object') return false;
    const old = ATRIUM_LEGACY_PATHS;
    const rawHome = normalizePath(String(raw.home || ''));
    const rawToday = normalizePath(String(raw.todayTargetFile || ''));
    const rawAttach = normalizePath(String(raw.attachmentRoot || ''));
    const legacyHome = rawHome === old.home;
    const legacyToday = rawToday === old.todayTarget;
    const legacyAttach = rawAttach === old.attachments;
    // 全新安装没有旧 data.json（raw 为空），绝不能顺手重命名库里本来就有的同名文件夹。
    if (!legacyHome && !legacyToday && !legacyAttach) return false;
    let migrated = false;

    if (legacyHome) {
      const movedFolder = await this.moveVaultEntry(old.studio, PATHS.studio);
      if (movedFolder) migrated = true;
      if (await this.moveVaultEntry(`${PATHS.studio}/工作台.md`, PATHS.home)) migrated = true;
      if (await this.moveVaultEntry(old.home, PATHS.home)) migrated = true;
      if (await this.moveVaultEntry(old.todayTarget, PATHS.todayTarget)) migrated = true;
      if (await this.moveVaultEntry(old.howTo, PATHS.howTo)) migrated = true;
      if (await this.moveVaultEntry(old.cleanReport, PATHS.cleanReport)) migrated = true;
      // 旧目录已经空掉时清理掉，避免侧栏多出一个空文件夹。
      try {
        const oldFolder = this.app.vault.getAbstractFileByPath(old.studio);
        if (oldFolder instanceof TFolder && !(oldFolder.children || []).length) {
          await this.app.vault.adapter.rmdir(old.studio, false);
        }
      } catch (_) {}
      raw.home = PATHS.home;
      if (legacyToday || !rawToday) raw.todayTargetFile = PATHS.todayTarget;
      migrated = true;
    } else if (legacyToday) {
      raw.todayTargetFile = PATHS.todayTarget;
      migrated = true;
    }

    if (legacyAttach) {
      if (await this.moveVaultEntry(old.attachments, PATHS.attachments)) migrated = true;
      raw.attachmentRoot = PATHS.attachments;
      migrated = true;
    }

    // 背景文件夹从 <附件根>/Atrium/Home 迁到 <附件根>/00-工作室/Home。
    // 此时附件根若已改名，真实目录已经在新的 attachRoot 之下。
    const attachRoot = normalizePath(String(raw.attachmentRoot || PATHS.attachments));
    const newBgDir = `${attachRoot}/${PATHS.studio}`;
    const bgDirCandidates = [`${attachRoot}/${old.studio}`];
    if (legacyAttach && attachRoot !== old.attachments) bgDirCandidates.push(`${old.attachments}/${old.studio}`);
    for (const srcDir of bgDirCandidates) {
      if (await this.moveVaultEntry(srcDir, newBgDir)) { migrated = true; break; }
    }
    const oldBgDir = `${attachRoot}/${old.studio}`;
    const bgPath = normalizePath(String(raw.homeBackgroundPath || ''));
    if (bgPath) {
      let mapped = bgPath;
      if (legacyAttach && mapped.startsWith(`${old.attachments}/`)) {
        mapped = `${PATHS.attachments}/${mapped.slice(old.attachments.length + 1)}`;
      }
      if (mapped.startsWith(`${oldBgDir}/`)) {
        mapped = `${newBgDir}/${mapped.slice(oldBgDir.length + 1)}`;
      }
      if (mapped !== bgPath) {
        raw.homeBackgroundPath = mapped;
        migrated = true;
      }
    }
    return migrated;
  }

  cssAttrValue(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  // 文件列表里只保留工作台入口笔记；今日目标、怎么用、清理报告等辅助文件与
    // 导出目录由插件自己维护，默认在侧栏隐藏，保持目录干净。
  applyInternalNavVisibility() {
    if (typeof document === 'undefined' || !document.head) return;
    const s = this.settings || {};
    let style = document.getElementById('atrium-internal-nav-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'atrium-internal-nav-style';
      document.head.appendChild(style);
    }
    const files = [
      s.howTo || PATHS.howTo,
      s.todayTargetFile || PATHS.todayTarget,
      PATHS.cleanReport
    ].map(p => normalizePath(String(p || ''))).filter(Boolean);
    const folders = [
      PATHS.exports,
      PATHS.moduleExports,
      PATHS.keptAttachments
    ].map(p => normalizePath(String(p || ''))).filter(Boolean);
    const selectors = [];
    for (const p of files) selectors.push(`.nav-file-title[data-path="${this.cssAttrValue(p)}"]`);
    for (const p of folders) {
      selectors.push(`.nav-folder-title[data-path="${this.cssAttrValue(p)}"]`);
      selectors.push(`.nav-folder-title[data-path="${this.cssAttrValue(p)}/"]`);
    }
    style.textContent = `${selectors.join(',\n')} { display: none !important; }`;
  }

  // 当前插件在库里的目录（.obsidian/plugins/<id>），内部状态文件跟随这个目录，不写死某个 id。
  pluginDataDir() {
    const dir = this.manifest && this.manifest.dir;
    if (dir) return normalizePath(dir);
    const configDir = (this.app && this.app.vault && this.app.vault.configDir) || '.obsidian';
    const id = (this.manifest && this.manifest.id) || 'atrium-studio';
    return normalizePath(`${configDir}/plugins/${id}`);
  }

  sanitizeAtriumSettings(s) {
    s.kicker = typeof s.kicker === 'string' ? s.kicker : 'ATRIUM';
    s.title = typeof s.title === 'string' ? s.title : '工作台';
    const pluginDir = this.pluginDataDir();
    const pathDefaults = {
      home: PATHS.home,
      templatesFolder: PATHS.templates,
      dailyFolder: PATHS.diary,
      inboxFolder: PATHS.inbox,
      attachmentRoot: PATHS.attachments,
      todayTargetFile: PATHS.todayTarget,
      todayTargetStatePath: `${pluginDir}/today-targets.json`,
      todayTargetBackupPath: `${pluginDir}/today-targets.backup.json`
    };
    for (const [key, def] of Object.entries(pathDefaults)) {
      if (typeof s[key] !== 'string' || !s[key].trim()) s[key] = def;
      else s[key] = this.normalizePathSetting(key, s[key], def);
    }
    // 这两个是插件内部状态文件，不是用户可配置路径，始终校正到当前插件目录。
    s.todayTargetStatePath = `${pluginDir}/today-targets.json`;
    s.todayTargetBackupPath = `${pluginDir}/today-targets.backup.json`;
    if (!s.homeBackgroundPath || typeof s.homeBackgroundPath !== 'string') s.homeBackgroundPath = '';
    if (!s.areaNotes || typeof s.areaNotes !== 'object' || Array.isArray(s.areaNotes)) s.areaNotes = {};
    s.hiddenFolders = Array.isArray(s.hiddenFolders)
      ? [...new Set(s.hiddenFolders.map(x => String(x || '').trim()).filter(Boolean))]
      : [];
    if (Array.isArray(s.entrances)) {
      const seen = new Set();
      const cleaned = [];
      for (const raw of s.entrances) {
        if (!raw || typeof raw !== 'object') continue;
        const status = String(raw.status || '').trim();
        if (!status || seen.has(status)) continue;
        seen.add(status);
        cleaned.push({
          status,
          label: String(raw.label || '').trim() || status,
          icon: String(raw.icon || '').trim() || STATUS_ICONS[status] || 'inbox'
        });
      }
      s.entrances = cleaned;
    }
    const rawBlocks = Array.isArray(s.blocks) ? s.blocks : [];
    const byId = new Map();
    for (const raw of rawBlocks) {
      const id = raw && raw.id;
      if (!ATRIUM_BLOCK_IDS.includes(id) || byId.has(id)) continue;
      const meta = ATRIUM_BLOCKS.find(b => b.id === id);
      byId.set(id, {
        id,
        title: String(raw.title || '').trim() || meta.title,
        enabled: raw.enabled !== false
      });
    }
    const ordered = [];
    for (const raw of rawBlocks) {
      const id = raw && raw.id;
      if (byId.has(id)) { ordered.push(byId.get(id)); byId.delete(id); }
    }
    for (const meta of ATRIUM_BLOCKS) {
      if (byId.has(meta.id)) { ordered.push(byId.get(meta.id)); byId.delete(meta.id); }
    }
    s.blocks = ordered;
    // 首页「新建」卡片：每项自定义名称、模板文件（可留空）和落点文件夹。
    s.noteTypes = Array.isArray(s.noteTypes)
      ? s.noteTypes.map(raw => {
          if (!raw || typeof raw !== 'object') return null;
          const label = String(raw.label || '').trim();
          const template = String(raw.template || '').trim();
          const folderRaw = String(raw.folder || '').trim();
          if (!label && !template && !folderRaw) return null;
          const folder = (folderRaw === '/' || folderRaw === '\\') ? '/' : (folderRaw ? normalizePath(folderRaw) : '');
          const tpl = template ? normalizePath(template) : '';
          const fallbackLabel = tpl ? tpl.split('/').pop().replace(/\.md$/i, '').replace(/模板$/, '') : '笔记';
          return {
            label: label || fallbackLabel || '笔记',
            template: tpl,
            folder,
            icon: String(raw.icon || '').trim()
          };
        }).filter(Boolean)
      : [];
  }

  scanStatusValues() {
    const counts = new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const raw = this.fm(f)['状态'];
      if (typeof raw !== 'string' && typeof raw !== 'number') continue;
      const value = String(raw).trim();
      if (!value) continue;
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    return counts;
  }

  async ensureHomeInitialized() {
    if (this.settings.homeInitialized) return;
    const path = normalizePath(this.settings.home || PATHS.home);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (!(existing instanceof TFile)) {
      const parent = path.split('/').slice(0, -1).join('/');
      if (parent) await this.ensureFolder(parent);
      await this.app.vault.create(path, '```atrium\n```\n');
    }
    this.settings.homeInitialized = true;
    await this.saveData(this.settings);
  }

  async ensureEntrancesInitialized() {
    if (Array.isArray(this.settings.entrances)) return;
    const counts = this.scanStatusValues();
    const legacy = ['待整理', '进行中', '复盘中'].filter(s => counts.has(s));
    let picked = legacy;
    if (!picked.length) {
      picked = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'))
        .slice(0, 3)
        .map(x => x[0]);
    }
    this.settings.entrances = picked.map(status => ({
      status,
      label: status,
      icon: STATUS_ICONS[status] || 'inbox'
    }));
    await this.saveData(this.settings);
  }

  async bootWorkbench() {
    this.decorateMarkdownViews();
    await this.ensureHomeInitialized().catch(() => {});
    await this.ensureEntrancesInitialized().catch(() => {});
    await this.ensureHowTo().catch(() => {});
    this._suspendDashRefresh = true;
    try { await this.sweepOldBackgrounds(); } catch (_) {}
    this.endDashSuspend(0);
    if (!this.settings.openHomeOnStartup) return;
    const home = this.app.vault.getAbstractFileByPath(this.settings.home);
    if (!(home instanceof TFile)) return;
    // 已打开就直接留用，不再抢焦点，也不覆盖任何现有标签。
    // 两个历史坑：
    //  1) 启动瞬间固定标签的 view.file 可能还没挂上，只看 view.file 会误判「没打开」；
    //  2) 误判后用 getLeaf(false) 取到的是「当前活动标签」，
    //     直接 setViewState 会把当前页面原地替换成工作台 —— 标签凭空消失。
    // 因此：识别兼容视图状态，且新建一律开新标签，绝不占用已有标签。
    const findHomeLeaf = () => this.app.workspace.getLeavesOfType('markdown')
      .find(leaf => this.leafFilePath(leaf) === home.path);
    let existing = findHomeLeaf();
    // 布局刚就绪时视图可能还在初始化，短暂重试几次再下结论。
    for (let i = 0; !existing && i < 6; i++) {
      await new Promise(r => window.setTimeout(r, 60));
      existing = findHomeLeaf();
    }
    if (existing) {
      // 只确保它是预览模式，不动活动标签、不抢用户当前正在看的页面。
      await this.forceHomePreview();
      return;
    }
    // 确实没打开时才新建，并固定使用新标签页 —— 这样绝不会顶掉用户已有的标签。
    const leaf = this.app.workspace.getLeaf('tab');
    await leaf.setViewState({
      type: 'markdown',
      active: true,
      state: { file: home.path, mode: 'preview', source: false }
    });
  }

  ymd(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  stamp(d = new Date()) { return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`; }
  cleanName(s) { return (s || '未命名').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/g, '') || '未命名'; }
  fm(file) { return (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {}; }

  async forcePathPreview(targetPath) {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (!view || !view.file || view.file.path !== targetPath) continue;
      try {
        const state = leaf.getViewState ? leaf.getViewState() : null;
        const mode = typeof view.getMode === 'function' ? view.getMode() : state?.state?.mode;
        const sourceOn = !!(state && state.state && state.state.source);
        if (mode === 'preview' && !sourceOn) continue;
        if (typeof view.setMode === 'function') {
          await view.setMode('preview');
          continue;
        }
        if (!state) continue;
        const inner = Object.assign({}, state.state || {}, { file: targetPath, mode: 'preview', source: false });
        await leaf.setViewState(Object.assign({}, state, { state: inner }));
      } catch (e) {
        console.warn('Atrium: failed to force preview mode', e);
      }
    }
  }

  async forceHomePreview() {
    if (this._suspendDashRefresh) return;
    return this.forcePathPreview(this.settings.home);
  }


  async ensureFolder(path) {
    path = normalizePath(path);
    if (!path) return;
    const parts = path.split('/');
    let cur = '';
    for (const part of parts) {
      cur = cur ? `${cur}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(cur)) {
        try { await this.app.vault.createFolder(cur); } catch (_) {}
      }
    }
  }

  /* ---------------- 固定页面：工作台首页唯一 ---------------- */

  // 取 leaf 当前承载的文件路径。启动初期 view.file 可能还没挂上，此时退到
  // 视图状态里读（固定标签、恢复中的标签都靠这一手才认得出）。
  leafFilePath(leaf) {
    const view = leaf && leaf.view;
    if (view && view.file && view.file.path) return view.file.path;
    try {
      const st = leaf.getViewState && leaf.getViewState();
      return (st && st.state && st.state.file) || null;
    } catch (_) {
      return null;
    }
  }

  // 白名单：工作台首页与设置里登记的区域首页走"单例"逻辑，其余笔记保持默认打开方式。
  isSingletonPage(path) {
    const p = normalizePath(path);
    if (!p) return false;
    const home = normalizePath(this.settings.home || '');
    if (p === home) return true;
    return Object.values(this.settings.areaNotes || {}).some(v => normalizePath(String(v || '')) === p);
  }

  // 先找、找到就跳、找不到才新建。任何情况下都不占用、不改写已有标签 ——
  // 尤其是用户手动固定的那个工作台标签，永远保持原内容。
  async openSingletonPage(path) {
    const p = normalizePath(path);
    if (!(this.app.vault.getAbstractFileByPath(p) instanceof TFile)) {
      new Notice(`找不到：${p}`);
      return;
    }
    const existing = this.app.workspace.getLeavesOfType('markdown')
      .find(leaf => this.leafFilePath(leaf) === p);
    if (existing) {
      this.app.workspace.setActiveLeaf(existing, { focus: true });
      this.app.workspace.revealLeaf(existing);
      await this.forcePathPreview(p);
      return;
    }
    // 新建一律新标签：绝不借用当前活动标签（那会把工作台顶成别的页面）。
    const leaf = this.app.workspace.getLeaf('tab');
    await leaf.setViewState({
      type: 'markdown',
      active: true,
      state: { file: p, mode: 'preview', source: false }
    });
  }

  // opts.newTab：在新标签页打开，不占用当前标签。
  // 注意：工作台与登记的区域首页已走上面的单例分支，它们的"已开就复用"规则不经过这里。
  async openPath(path, opts = {}) {
    path = normalizePath(path);
    // 工作台与区域首页：单例页面，统一走"先找再建"，覆盖命令 / 门面卡 /
    // 动作按钮 / 地图返回 等全部入口。
    if (this.isSingletonPage(path)) return this.openSingletonPage(path);
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) {
      let leaf = opts.newTab ? this.app.workspace.getLeaf('tab') : this.app.workspace.getLeaf(false);
      const viewState = leaf.getViewState ? leaf.getViewState() : {};
      const sameFile = leaf.view && leaf.view.file && leaf.view.file.path === path;
      if (viewState && viewState.pinned && !sameFile) leaf = this.app.workspace.getLeaf('tab');
      const forcePreview = path === this.settings.home || Object.values(this.settings.areaNotes || {}).includes(path);
      if (forcePreview) {
        if (sameFile) {
          this.app.workspace.setActiveLeaf(leaf, { focus: true });
          await this.forcePathPreview(path);
          return;
        }
        await leaf.setViewState({
          type: 'markdown',
          active: true,
          state: { file: path, mode: 'preview', source: false }
        });
      } else {
        await leaf.openFile(f);
      }
      return;
    }
    new Notice(`找不到：${path}`);
  }

  async openPathSplit(path) {
    path = normalizePath(path);
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) {
      new Notice(`找不到：${path}`);
      return;
    }
    const leaf = this.app.workspace.getLeaf('split', 'vertical');
    await leaf.openFile(f);
  }



  async createUnique(path, content, opts = {}) {
    path = normalizePath(path);
    await this.ensureFolder(path.split('/').slice(0, -1).join('/'));
    let candidate = path;
    let i = 2;
    while (this.app.vault.getAbstractFileByPath(candidate)) {
      const dot = path.lastIndexOf('.');
      candidate = `${path.slice(0, dot)} ${i++}${path.slice(dot)}`;
    }
    const f = await this.app.vault.create(candidate, content);
    // 新建只负责建出来，不抢当前视图。要打开时由调用方显式传 { open: true }。
    if (opts.open === true) await this.app.workspace.getLeaf(false).openFile(f);
    return f;
  }

  async askTitle(kind, defaultValue = '') {
    const titles = {
      '灵感': ['新建灵感', '输入灵感标题'],
      '资料': ['新建资料', '输入资料标题'],
      '文章': ['新建文章', '输入文章标题'],
      '项目': ['新建项目', '输入项目名称'],
      '读书': ['新建读书笔记', '输入书名'],
      '笔记': ['新建笔记', '输入标题'],
      '一类': ['新建一类', '输入这一类的名字']
    };
    const [title, placeholder] = titles[kind] || [`新建${kind || '笔记'}`, '输入标题'];
    const modal = new AtriumTitleModal(this.app, title, placeholder, defaultValue);
    modal.open();
    const value = await modal.promise;
    return value ? this.cleanName(value) : null;
  }

  defaultNoteStatus() {
    const list = Array.isArray(this.settings.entrances) ? this.settings.entrances : [];
    const first = list.find(e => e && String(e.status || '').trim());
    return first ? String(first.status).trim() : '';
  }

  yamlScalar(value) {
    const s = String(value || '');
    return /[:#\[\]{},&*!|>'"%@`]/.test(s) || /^\s|\s$/.test(s) ? JSON.stringify(s) : s;
  }

  // 路径归一化：空值回退默认；只有「日记 / 收件箱」允许把库根目录记为 '/'。
  normalizePathSetting(key, value, def) {
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return def;
    if (raw === '/' || raw === '\\') return (key === 'dailyFolder' || key === 'inboxFolder') ? '/' : def;
    return normalizePath(raw);
  }

  folderValue(folder) {
    const raw = String(folder == null ? '' : folder).trim();
    if (!raw) return '';
    if (raw === '/' || raw === '\\') return '/';
    return normalizePath(raw);
  }

  joinFolder(folder, name) {
    const base = this.folderValue(folder);
    if (!base || base === '/') return String(name || '').replace(/^\/+/, '');
    return `${base}/${String(name || '').replace(/^\/+/, '')}`;
  }

  folderAvailable(folder) {
    const raw = this.folderValue(folder);
    if (!raw) return false;
    if (raw === '/') return true;
    return this.app.vault.getAbstractFileByPath(raw) instanceof TFolder;
  }

  folderDisplay(folder) {
    const raw = String(folder == null ? '' : folder).trim();
    if (!raw) return '未设置';
    if (raw === '/' || raw === '\\') return '库根目录';
    return normalizePath(raw);
  }

  pathSettingMeta(key) {
    return ATRIUM_PATH_META.find(x => x.key === key) || null;
  }

  pathStatusText(key) {
    const meta = this.pathSettingMeta(key);
    if (!meta) return '';
    const value = this.settings[key];
    if (meta.kind === 'file') {
      const path = normalizePath(value || meta.def);
      const exists = this.app.vault.getAbstractFileByPath(path) instanceof TFile;
      return exists ? `已找到「${path}」` : `找不到「${path}」（首次启用会自动创建，或请检查路径）`;
    }
    const raw = this.folderValue(value);
    if (this.folderAvailable(raw)) return `已找到「${this.folderDisplay(raw)}」`;
    return `未找到「${this.folderDisplay(raw)}」`;
  }

  showPathSetupPrompt(opts = {}) {
    new AtriumPathSetupModal(this.app, this, opts).open();
  }

  openPluginSettings() {
    try {
      const setting = this.app.setting;
      if (setting) {
        if (typeof setting.open === 'function') setting.open();
        if (typeof setting.openTabById === 'function') setting.openTabById(this.manifest.id || 'atrium-studio');
        return;
      }
    } catch (e) {
      console.warn('Atrium: failed to open plugin settings', e);
    }
    try {
      if (this.app.commands && typeof this.app.commands.executeCommandById === 'function') {
        this.app.commands.executeCommandById('app:open-settings');
      }
    } catch (_) {}
    new Notice('请打开 设置 → 第三方插件 → Atrium 调整路径');
  }

  folderChoices(opts = {}) {
    const out = [];
    if (opts.allowRoot) out.push({ id: '/', label: '库根目录', icon: 'folder-root' });
    const studio = normalizePath(PATHS.studio);
    const skip = new Set((opts.skip || [])
      .map(key => {
        const meta = this.pathSettingMeta(key);
        return this.folderValue(this.settings[key] || (meta ? meta.def : '') || '');
      })
      .filter(v => v && v !== '/')
      .map(v => normalizePath(v)));
    const isSkipped = p => [...skip].some(sp => p === sp || p.startsWith(`${sp}/`));
    const walk = (folder, depth) => {
      const children = (folder.children || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'zh'));
      for (const c of children) {
        if (!(c instanceof TFolder)) continue;
        if (c.name.startsWith('.')) continue;
        const p = normalizePath(c.path || c.name);
        if (!p || p === studio || p.startsWith(`${studio}/`)) continue;
        if (isSkipped(p)) continue;
        out.push({ id: p, label: p, icon: depth === 0 ? 'folder' : 'folder-open' });
        if (depth < 6) walk(c, depth + 1);
      }
    };
    walk(this.app.vault.getRoot(), 0);
    return out;
  }

  async pickTargetFolder(title = '选择文件夹', opts = {}) {
    const choices = this.folderChoices(opts);
    const picked = await this.pickOption(title, choices, {
      hint: opts.hint || '选择一个库里已有的文件夹，选定后会立即保存到设置。'
    });
    if (picked === null || picked === undefined) return null;
    return picked;
  }

  noteTypeIcon(label) {
    const map = {
      '灵感': 'sparkles',
      '资料': 'library',
      '文章': 'file-pen',
      '项目': 'folder-kanban',
      '读书': 'book-open',
      '笔记': 'file-text'
    };
    return map[String(label || '').trim()] || 'file-plus';
  }

    // 从模板文件夹自动识别常见命名风格的 xxx模板.md，作为未配置「新建类型」时的默认卡片。
  discoverTemplateTypes() {
    const templatesFolder = this.folderValue(this.settings.templatesFolder || PATHS.templates);
    if (!templatesFolder) return [];
    const folder = this.app.vault.getAbstractFileByPath(templatesFolder);
    if (!(folder instanceof TFolder)) return [];
    return (folder.children || [])
      .filter(c => c instanceof TFile && c.extension === 'md' && !this.isDiaryTemplate(c))
      .sort((a, b) => a.basename.localeCompare(b.basename, 'zh'))
      .map(file => {
        const label = (file.basename || '').replace(/模板$/, '') || '笔记';
        let folderPath = '';
        const fmDest = this.fm(file)['落点'];
        if (typeof fmDest === 'string' && fmDest.trim()) {
          const raw = fmDest.trim();
          folderPath = (raw === '/' || raw === '\\') ? '/' : normalizePath(raw);
        }
        return { label, template: file.path, folder: folderPath, icon: '' };
      });
  }

  noteTypeEntries() {
    const configured = Array.isArray(this.settings.noteTypes) ? this.settings.noteTypes : [];
    if (configured.length) {
      return configured.map(raw => ({
        label: String(raw.label || '').trim() || '笔记',
        template: raw.template ? normalizePath(raw.template) : '',
        folder: raw.folder || '',
        icon: String(raw.icon || '').trim()
      }));
    }
    return this.discoverTemplateTypes();
  }

  // 设置页开始编辑时，把自动识别出的模板固化为可保存的自定义列表。
  ensureConfiguredNoteTypes() {
    if (!Array.isArray(this.settings.noteTypes)) this.settings.noteTypes = [];
    if (!this.settings.noteTypes.length) {
      this.settings.noteTypes = this.discoverTemplateTypes().map(x => ({
        label: x.label, template: x.template, folder: x.folder, icon: x.icon || ''
      }));
    }
    return this.settings.noteTypes;
  }

  async createInspiration(interactive = false) {
    const entries = this.noteTypeEntries();
    const entry = entries.find(e => e.label === '灵感');
    if (entry) return this.createNewTypeEntry(entry, null, {});
    const templatesFolder = this.folderValue(this.settings.templatesFolder || PATHS.templates);
    const file = templatesFolder ? this.app.vault.getAbstractFileByPath(this.joinFolder(templatesFolder, '灵感模板.md')) : null;
    if (file instanceof TFile) return this.createFromTemplateFile(file);
    this.showPathSetupPrompt({
      title: '还没有「灵感」类型',
      message: '请到设置里添加一个名称为「灵感」的新建类型，填写模板文件（可留空）和落点文件夹，保存后再试。',
      settingPath: '设置 → 第三方插件 → Atrium → 新建类型'
    });
  }

  async createFromTemplate(kind) {
    const label = String(kind || '').trim() || '笔记';
    const entry = this.noteTypeEntries().find(e => e.label === label);
    if (entry) return this.createNewTypeEntry(entry, null, {});
    const templatesFolder = this.folderValue(this.settings.templatesFolder || PATHS.templates);
    const file = templatesFolder ? this.app.vault.getAbstractFileByPath(this.joinFolder(templatesFolder, `${label}模板.md`)) : null;
    if (file instanceof TFile) return this.createFromTemplateFile(file);
    this.showPathSetupPrompt({
      title: `还没有「${label}」类型`,
      message: `请到设置里添加名称为「${label}」的新建类型（模板文件可留空），并填写落点文件夹，保存后再试。`,
      settingPath: '设置 → 第三方插件 → Atrium → 新建类型'
    });
  }

  async openToday() {
    const templatesFolder = this.folderValue(this.settings.templatesFolder || PATHS.templates);
    const tplFile = templatesFolder ? this.app.vault.getAbstractFileByPath(this.joinFolder(templatesFolder, '日记模板.md')) : null;
    let tpl = '';
    let tplDest = '';
    if (tplFile instanceof TFile) {
      tpl = await this.app.vault.read(tplFile);
      tplDest = ((tpl.match(/^落点:\s*(.+)$/m) || [])[1] || '').trim();
      tpl = tpl.replace(/\{\{date:YYYY-MM-DD\}\}/g, this.ymd());
    }
    const dailyRaw = this.folderValue(this.settings.dailyFolder);
    const targetRaw = tplDest ? this.folderValue(tplDest) : dailyRaw;
    if (!this.folderAvailable(targetRaw)) {
      if (tplDest) {
        this.showPathSetupPrompt({
          title: '先设置日记文件夹',
          message: `日记模板里写的「落点」文件夹「${this.folderDisplay(tplDest)}」在库里不存在。请到插件设置里调整「日记文件夹」，或者把日记模板的「落点」改成已有文件夹，保存后再点「今日日记」。`,
          folderKey: 'dailyFolder'
        });
      } else {
        this.showPathSetupPrompt({
          title: '先设置日记文件夹',
          message: `「今日日记」还不知道该把今天的笔记放进哪个文件夹：${dailyRaw ? `设置的日记文件夹「${this.folderDisplay(dailyRaw)}」在库里不存在` : '日记文件夹还没有设置'}。请先到插件设置里填写日记文件夹路径，保存后再点「今日日记」。`,
          folderKey: 'dailyFolder'
        });
      }
      return;
    }
    const path = this.joinFolder(targetRaw, `${this.ymd()}.md`);
    let f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) {
      if (tpl && !tpl.includes(`# ${this.ymd()}`)) {
        if (tpl.startsWith('---')) tpl = tpl.replace(/^(---[\s\S]*?---\s*)/, `$1\n# ${this.ymd()}\n\n`);
        else tpl = `# ${this.ymd()}\n\n${tpl}`;
      }
      f = await this.createUnique(path, tpl || `# ${this.ymd()}\n`, { open: true });
    } else {
      await this.openPath(f.path);
    }
  }

  meaningfulFiles() {
    const templates = normalizePath(this.settings.templatesFolder || PATHS.templates);
    return this.app.vault.getMarkdownFiles().filter(f =>
      !f.path.startsWith(`${templates}/`) &&
      !f.path.startsWith('.trash/') &&
      !f.path.startsWith(`${PATHS.studio}/`) &&
      !Object.values(this.settings.areaNotes || {}).includes(f.path) &&
      f.path !== this.settings.home
    );
  }


  scheduleDynamicRefresh(kind = 'content') {
    if (this._rehouseRunning) { this._rehouseRefreshPending = true; return; }
    // 结构变化（新建 / 删除 / 重命名）比内容变化优先级更高
    const pending = this._dashPending || (this._dashPending = { structure: false, content: false });
    if (kind === 'structure') pending.structure = true; else pending.content = true;
    this.armSuspendWatchdog();
    // 挂起期间只记账，恢复后由 flushPendingDashRefresh 补跑，避免丢事件
    if (this._suspendDashRefresh) return;
    if (this._dynamicRefreshTimer) window.clearTimeout(this._dynamicRefreshTimer);
    this._dynamicRefreshTimer = window.setTimeout(() => {
      this._dynamicRefreshTimer = null;
      this.runDynamicRefresh();
    }, 260);
  }

  // 挂起标志有可能因异常路径（弹窗取消、异步中断、异常抛出）没被释放，
  // 那样所有后续刷新都会永远停在 return 上，表现就是「删了/建了但界面不动」。
  // 这里给一笔硬兜底：只要有事件在排队，超过 1.5s 仍没落地就强制放行并补跑一次。
  armSuspendWatchdog() {
    if (this._dashWatchdog) window.clearTimeout(this._dashWatchdog);
    this._dashWatchdog = window.setTimeout(() => {
      this._dashWatchdog = null;
      const pending = this._dashPending;
      if (!pending || (!pending.structure && !pending.content)) return;
      if (!this._suspendDashRefresh) return; // 正常路径已经处理过了
      console.warn('Atrium: 刷新挂起超时，强制恢复');
      this._suspendDashRefresh = false;
      try { this.runDynamicRefresh(); } catch (e) { console.error('Atrium watchdog refresh failed', e); }
    }, 1500);
  }

  flushPendingDashRefresh() {
    const pending = this._dashPending;
    this._dashPending = null;
    if (!pending || (!pending.structure && !pending.content)) return;
    this.scheduleDynamicRefresh(pending.structure ? 'structure' : 'content');
  }

  cancelPendingDashRefresh() {
    this._dashPending = null;
    if (this._dynamicRefreshTimer) window.clearTimeout(this._dynamicRefreshTimer);
    this._dynamicRefreshTimer = null;
  }


  // 挂起结束：补跑挂起期间被压住的刷新事件，不再静默丢弃。
  endDashSuspend(delay = 400) {
    const release = () => {
      this._suspendDashRefresh = false;
      this.flushPendingDashRefresh();
    };
    if (delay > 0) window.setTimeout(release, delay);
    else release();
  }

  runDynamicRefresh() {
    if (this._rehouseRunning) { this._rehouseRefreshPending = true; return; }
    if (this._suspendDashRefresh) return;
    const pending = this._dashPending;
    this._dashPending = null;
    const mode = pending && pending.structure ? 'structure' : 'content';
    if (typeof this.refreshDashboardBits === 'function') this.refreshDashboardBits(mode);
    this.app.workspace.getLeavesOfType('atrium-map').forEach(leaf => {
      const view = leaf.view;
      if (view && typeof view.render === 'function') view.render().catch(() => {});
    });
  }

  // 区域首页数据：只统计设置 areaNotes 里登记且当前库里真实存在的笔记所在文件夹。
  // 默认 areaNotes 为空，所以不改设置的库不会看到任何区域首页，也不会在启动报错。
  portalDataset() {
    const out = {};
    const notes = this.app.vault.getMarkdownFiles();
    const areaNotes = this.settings.areaNotes || {};
    const entrances = Array.isArray(this.settings.entrances) ? this.settings.entrances : [];
    for (const [slug, rawPath] of Object.entries(areaNotes)) {
      const path = normalizePath(String(rawPath || ''));
      if (!path) continue;
      const file = this.app.vault.getAbstractFileByPath(path);
      if (!(file instanceof TFile)) continue;
      const folder = path.split('/').slice(0, -1).join('/');
      const inFolder = notes.filter(f => f.path === path || (folder && f.path.startsWith(`${folder}/`)));
      const recent = inFolder.slice().sort((a, b) => b.stat.mtime - a.stat.mtime);
      const stats = [`共 ${inFolder.length} 篇`];
      for (const ent of entrances) {
        const status = String(ent && ent.status || '').trim();
        if (!status) continue;
        const n = inFolder.filter(f => String(this.fm(f)['状态'] ?? '').trim() === status).length;
        const label = String(ent.label || status).trim() || status;
        stats.push(`${label} ${n}`);
      }
      out[slug] = {
        title: file.basename || folder || slug,
        icon: 'layout-dashboard',
        stats,
        meta: stats.join(' · '),
        detail: recent.slice(0, 5).map(f => f.basename),
        files: recent,
        allFiles: inFolder,
        sections: [
          { title: '最近笔记', files: recent.slice(0, 20), emptyText: '这个区域还没有笔记。' }
        ],
        openPath: path
      };
    }
    return out;
  }

  createAreaList(parent, title, files, emptyText = '暂无内容') {
    const section = parent.createDiv({ cls: 'atrium-area-section' });
    section.createEl('h2', { text: title });
    if (!files.length) {
      section.createDiv({ cls: 'atrium-area-empty', text: emptyText });
      return;
    }
    const list = section.createDiv({ cls: 'atrium-area-list' });
    files.forEach(f => {
      const row = list.createDiv({ cls: 'atrium-area-row', attr: { role: 'button', tabindex: '0' } });
      const body = row.createDiv({ cls: 'atrium-area-row-body' });
      body.createDiv({ cls: 'atrium-area-row-title', text: f.basename });
      const fm = this.fm(f);
      const bits = [];
      if (fm['状态']) bits.push(String(fm['状态']));
      bits.push(f.parent ? f.parent.path : '');
      body.createDiv({ cls: 'atrium-area-row-meta', text: bits.filter(Boolean).join(' · ') });
      const open = () => this.openPath(f.path);
      row.addEventListener('click', open);
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
  }

  async renderAreaDashboard(el, slug) {
    el.empty();
    const key = String(slug || '').trim();
    let info = this.portalDataset()[key];
    if (!info && key) {
      // 也允许在 atrium-area 代码块里直接写库内文件夹路径。
      const folderPath = normalizePath(key);
      const folder = this.app.vault.getAbstractFileByPath(folderPath);
      if (folder instanceof TFolder) {
        const notes = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(`${folderPath}/`));
        const recent = notes.slice().sort((a, b) => b.stat.mtime - a.stat.mtime);
        const stats = [`共 ${notes.length} 篇`];
        info = {
          title: folder.name,
          icon: 'layout-dashboard',
          stats,
          meta: stats.join(' · '),
          sections: [{ title: '最近笔记', files: recent.slice(0, 20), emptyText: '这个区域还没有笔记。' }],
          openPath: ''
        };
      }
    }
    if (!info) {
      el.createDiv({ cls: 'atrium-area-error', text: '无法识别这个工作区入口。请在 atrium-area 代码块里写已有文件夹路径，或在设置 areaNotes 里登记区域。' });
      return;
    }
    el.addClass('atrium-area-dashboard');
    el.dataset.area = key;

    const head = el.createDiv({ cls: 'atrium-area-head' });
    const headMain = head.createDiv({ cls: 'atrium-area-head-main' });
    const icon = headMain.createDiv({ cls: 'atrium-area-head-icon' });
    setIcon(icon, info.icon);
    const headText = headMain.createDiv({ cls: 'atrium-area-head-text' });
    headText.createEl('h1', { text: info.title });
    headText.createDiv({ cls: 'atrium-area-head-meta', text: '实时读取当前 Vault 文件与 Properties，无需手工维护此首页。' });

    const actionMap = {
      sui: ['新建灵感', 'sparkles', () => this.createInspiration(true)],
      life: ['今日笔记', 'calendar-days', () => this.openToday()],
      article: ['新建文章', 'file-pen', () => this.createFromTemplate('文章', true)],
      code: ['新建项目', 'folder-kanban', () => this.createFromTemplate('项目', true)],
      book: ['新建读书笔记', 'book-open', () => this.createFromTemplate('读书', true)]
    };
    const action = actionMap[key];
    if (action) this.createAction(head, action[0], action[1], action[2], 'small primary atrium-area-action');

    const summary = el.createDiv({ cls: 'atrium-area-summary' });
    (info.stats || [info.meta]).forEach((x, index) => {
      const card = summary.createDiv({ cls: `atrium-area-stat ${index === 0 ? 'is-total' : ''}` });
      const match = String(x).match(/^(.*?)(\d+)\s*(.*)$/);
      if (match) {
        card.createDiv({ cls: 'atrium-area-stat-label', text: match[1].trim() || '总数' });
        card.createDiv({ cls: 'atrium-area-stat-value', text: match[2] });
        if (match[3].trim()) card.createDiv({ cls: 'atrium-area-stat-unit', text: match[3].trim() });
      } else {
        card.createDiv({ cls: 'atrium-area-stat-label', text: x });
      }
    });

    (info.sections || []).forEach(section => this.createAreaList(el, section.title, section.files || [], section.emptyText || '暂无内容'));
  }

  formatWeekday(d = new Date()) {
    return d.toLocaleDateString('zh-CN', { weekday: 'long' });
  }

  formatDateTimeField(value) {
    if (!value || !value.dueAt) return '选择日期与时间';
    return this.formatGoalDue(value) || '选择日期与时间';
  }

  createDateTimeField(parent, initial = null, onChange = null) {
    let value = this.normalizeSchedule(initial);
    const field = parent.createDiv({ cls: 'atrium-date-field' });
    const button = field.createEl('button', { cls: 'atrium-date-field-main', attr: { type: 'button', 'aria-label': '选择日期与时间' } });
    const ico = button.createSpan({ cls: 'js-icon' }); setIcon(ico, 'calendar-clock');
    const label = button.createSpan({ cls: 'atrium-date-field-label' });
    const clear = field.createEl('button', { cls: 'atrium-date-field-clear', attr: { type: 'button', 'aria-label': '清除日期时间' } });
    setIcon(clear, 'x');

    const update = () => {
      label.textContent = this.formatDateTimeField(value);
      field.toggleClass('has-value', Boolean(value));
      clear.style.display = value ? '' : 'none';
    };
    const setValue = next => {
      value = this.normalizeSchedule(next);
      update();
      if (onChange) onChange(value);
    };
    button.addEventListener('click', evt => {
      evt.preventDefault(); evt.stopPropagation();
      this.openDateTimePicker(button, value, setValue);
    });
    clear.addEventListener('click', evt => {
      evt.preventDefault(); evt.stopPropagation();
      setValue(null);
    });
    update();
    return { getValue: () => value, setValue, element: field };
  }

  normalizeSchedule(value) {
    if (!value) return null;
    if (typeof value === 'string') {
      const dueAt = this.normalizeIso(value);
      return dueAt ? { dueAt, remind: true } : null;
    }
    const dueAt = this.normalizeIso(value.dueAt);
    if (!dueAt) return null;
    return { dueAt, remind: value.remind !== false };
  }

  readDue(dueAt, remind) {
    const d = new Date(dueAt);
    if (Number.isNaN(d.getTime())) return null;
    if (remind === false) {
      const now = new Date();
      return {
        date: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1),
        hour: now.getHours(),
        minute: now.getMinutes(),
        remind: false
      };
    }
    return {
      date: new Date(d.getFullYear(), d.getMonth(), d.getDate()),
      hour: d.getHours(),
      minute: d.getMinutes(),
      remind: true
    };
  }

  dueStamp(date, hour, minute, remind) {
    const stamp = remind
      ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0)
      : new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
    return stamp.toISOString();
  }

  openDateTimePicker(anchor, initial, onApply) {
    document.querySelectorAll('.atrium-date-popover').forEach(x => x.remove());
    const parsed = initial && initial.dueAt ? this.readDue(initial.dueAt, initial.remind !== false) : null;
    const now = new Date();
    let selected = parsed ? new Date(parsed.date) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let shown = new Date(selected.getFullYear(), selected.getMonth(), 1);
    let remind = parsed ? parsed.remind : false;

    const pop = document.body.createDiv({ cls: 'atrium-date-popover' });
    pop.setAttribute('tabindex', '-1');
    const header = pop.createDiv({ cls: 'atrium-date-popover-head' });
    const prev = header.createEl('button', { cls: 'atrium-date-nav', attr: { type: 'button', 'aria-label': '上个月' } });
    prev.textContent = '‹';
    const monthLabel = header.createDiv({ cls: 'atrium-date-month-label' });
    const next = header.createEl('button', { cls: 'atrium-date-nav', attr: { type: 'button', 'aria-label': '下个月' } });
    next.textContent = '›';

    const weekdays = pop.createDiv({ cls: 'atrium-date-weekdays' });
    ['一','二','三','四','五','六','日'].forEach(x => weekdays.createSpan({ text: x }));
    const grid = pop.createDiv({ cls: 'atrium-date-grid' });

    const remindRow = pop.createDiv({ cls: 'atrium-date-remind' });
    remindRow.createSpan({ text: '提醒时间' });
    const toggle = remindRow.createEl('button', { cls: 'atrium-date-switch', attr: { type: 'button', 'aria-label': '提醒时间' } });
    const wheels = pop.createDiv({ cls: 'atrium-time-wheels' });

    const makeWheel = (max, initialValue, aria) => {
      let current = Math.max(0, Math.min(max, Number(initialValue) || 0));
      const wheel = wheels.createDiv({ cls: 'atrium-time-wheel' });
      const before = wheel.createEl('button', { cls: 'atrium-time-wheel-adjacent', attr: { type: 'button', tabindex: '-1', 'aria-label': `${aria}减一` } });
      const input = wheel.createEl('input', { type: 'text', attr: { inputmode: 'numeric', maxlength: '2', 'aria-label': aria } });
      const after = wheel.createEl('button', { cls: 'atrium-time-wheel-adjacent', attr: { type: 'button', tabindex: '-1', 'aria-label': `${aria}加一` } });
      const normalize = v => ((v % (max + 1)) + (max + 1)) % (max + 1);
      const paint = () => {
        current = normalize(current);
        before.textContent = String(normalize(current - 1)).padStart(2, '0');
        input.value = String(current).padStart(2, '0');
        after.textContent = String(normalize(current + 1)).padStart(2, '0');
      };
      const set = v => {
        if (!remind) return paint();
        current = normalize(Number(v) || 0);
        paint();
      };
      before.addEventListener('click', () => set(current - 1));
      after.addEventListener('click', () => set(current + 1));
      wheel.addEventListener('wheel', evt => { if (!remind) return; evt.preventDefault(); set(current + (evt.deltaY > 0 ? 1 : -1)); }, { passive: false });
      input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 2); });
      const commit = () => set(parseInt(input.value || '0', 10) || 0);
      input.addEventListener('change', commit);
      input.addEventListener('blur', commit);
      paint();
      return { get: () => current, set: v => { current = normalize(Number(v) || 0); paint(); }, input };
    };

    const hourWheel = makeWheel(23, parsed ? parsed.hour : now.getHours(), '小时');
    wheels.createDiv({ cls: 'atrium-time-colon', text: ':' });
    const minuteWheel = makeWheel(59, parsed ? parsed.minute : now.getMinutes(), '分钟');

    const actions = pop.createDiv({ cls: 'atrium-date-popover-actions' });
    const leftActions = actions.createDiv({ cls: 'atrium-date-actions-left' });
    const rightActions = actions.createDiv({ cls: 'atrium-date-actions-right' });
    const clearBtn = leftActions.createEl('button', { cls: 'atrium-date-text-btn', text: '清除时间', attr: { type: 'button' } });
    const todayBtn = rightActions.createEl('button', { cls: 'atrium-date-text-btn', text: '今天', attr: { type: 'button' } });
    const okBtn = rightActions.createEl('button', { cls: 'atrium-date-text-btn atrium-date-confirm', text: '确定', attr: { type: 'button' } });

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', position);
      pop.remove();
    };
    const onKey = evt => {
      if (evt.key !== 'Escape') return;
      evt.preventDefault();
      evt.stopPropagation();
      close();
    };
    const outside = evt => { if (!pop.contains(evt.target) && !anchor.contains(evt.target)) close(); };
    const paintRemind = () => {
      toggle.classList.toggle('is-on', remind);
      toggle.setAttribute('aria-pressed', remind ? 'true' : 'false');
      wheels.classList.toggle('is-off', !remind);
      hourWheel.input.disabled = !remind;
      minuteWheel.input.disabled = !remind;
    };
    const render = () => {
      monthLabel.textContent = `${shown.getFullYear()}年${shown.getMonth()+1}月`;
      grid.empty();
      const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
      const mondayIndex = (first.getDay() + 6) % 7;
      const days = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
      const count = Math.ceil((mondayIndex + days) / 7) * 7;
      const start = new Date(first.getFullYear(), first.getMonth(), 1 - mondayIndex);
      const today = new Date();
      for (let i = 0; i < count; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        const b = grid.createEl('button', { cls: 'atrium-date-day', text: String(d.getDate()), attr: { type: 'button' } });
        if (d.getMonth() !== shown.getMonth()) b.addClass('is-outside');
        if (d.toDateString() === today.toDateString()) b.addClass('is-today');
        if (d.toDateString() === selected.toDateString()) b.addClass('is-selected');
        b.addEventListener('click', () => {
          selected = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          shown = new Date(d.getFullYear(), d.getMonth(), 1);
          render();
        });
      }
      paintRemind();
    };
    const position = () => {
      const r = anchor.getBoundingClientRect();
      const pw = Math.min(220, window.innerWidth - 20);
      pop.style.width = `${pw}px`;
      let left = Math.min(Math.max(10, r.left), window.innerWidth - pw - 10);
      let top = r.bottom + 8;
      const ph = pop.offsetHeight || 360;
      if (top + ph > window.innerHeight - 10) top = Math.max(10, r.top - ph - 8);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };

    prev.addEventListener('click', () => { shown = new Date(shown.getFullYear(), shown.getMonth() - 1, 1); render(); });
    next.addEventListener('click', () => { shown = new Date(shown.getFullYear(), shown.getMonth() + 1, 1); render(); });
    toggle.addEventListener('click', () => { remind = !remind; paintRemind(); });
    clearBtn.addEventListener('click', () => { remind = false; paintRemind(); });
    todayBtn.addEventListener('click', () => {
      const d = new Date();
      selected = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      shown = new Date(d.getFullYear(), d.getMonth(), 1);
      if (remind) {
        hourWheel.set(d.getHours());
        minuteWheel.set(d.getMinutes());
      }
      render();
    });
    okBtn.addEventListener('click', () => {
      onApply({ dueAt: this.dueStamp(selected, hourWheel.get(), minuteWheel.get(), remind), remind });
      close();
    });
    render();
    requestAnimationFrame(() => {
      position();
      pop.focus();
      document.addEventListener('mousedown', outside, true);
      document.addEventListener('keydown', onKey, true);
    });
    window.addEventListener('resize', position);
  }

  async ensureSystemNotificationPermission() {
    if (!this.settings.systemGoalNotifications) return false;
    try {
      if (!('Notification' in window)) return false;
      if (window.Notification.permission === 'granted') return true;
      if (window.Notification.permission === 'denied') return false;
      const result = await window.Notification.requestPermission();
      return result === 'granted';
    } catch (_) { return false; }
  }

  playGoalReminderSound() {
    if (!this.settings.goalReminderSound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.52);
      gain.connect(ctx.destination);
      [0, 0.22].forEach((delay, index) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = index ? 880 : 740;
        osc.connect(gain);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.18);
      });
      window.setTimeout(() => { try { ctx.close(); } catch (_) {} }, 900);
    } catch (_) {}
  }

  async showGoalReminder(todo) {
    let sentSystem = false;
    try {
      if (await this.ensureSystemNotificationPermission()) {
        const n = new window.Notification('Atrium · 目标到期', {
          body: todo.text,
          tag: `atrium-goal-${todo.id}`,
          renotify: true,
          silent: false
        });
        n.onclick = () => {
          try { window.focus(); } catch (_) {}
          this.openPath(this.settings.home).catch(() => {});
          try { n.close(); } catch (_) {}
        };
        sentSystem = true;
      }
    } catch (_) {}
    this.playGoalReminderSound();
    new Notice(`${sentSystem ? '已发送系统提醒 · ' : ''}目标到期：${todo.text}`, 8000);
  }


  newTodayTodoId() {
    try {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
    } catch (_) {}
    return `todo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  newHistoryId() {
    return `history-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  normalizeIso(value) {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  sanitizeTodayTodo(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = String(raw.text || '').trim();
    if (!text) return null;
    const completed = Boolean(raw.completed);
    return {
      id: String(raw.id || this.newTodayTodoId()),
      text,
      note: typeof raw.note === 'string' ? raw.note : '',
      completed,
      completedAt: completed ? this.normalizeIso(raw.completedAt) : null,
      createdAt: this.normalizeIso(raw.createdAt) || new Date().toISOString(),
      dueAt: this.normalizeIso(raw.dueAt),
      remind: raw.remind === false ? false : true,
      remindedAt: this.normalizeIso(raw.remindedAt)
    };
  }

  sanitizeHistoryItem(raw) {
    const todo = this.sanitizeTodayTodo(raw);
    if (!todo) return null;
    return Object.assign(todo, {
      historyId: String(raw.historyId || this.newHistoryId()),
      archivedAt: this.normalizeIso(raw.archivedAt) || new Date().toISOString(),
      archiveReason: raw.archiveReason === 'completed' ? 'completed' : 'removed'
    });
  }

  sanitizeTodayState(raw) {
    const todos = Array.isArray(raw?.todos) ? raw.todos.map(x => this.sanitizeTodayTodo(x)).filter(Boolean) : [];
    const history = Array.isArray(raw?.history) ? raw.history.map(x => this.sanitizeHistoryItem(x)).filter(Boolean) : [];
    const seen = new Set();
    const unique = [];
    for (const todo of todos) {
      if (seen.has(todo.id)) todo.id = this.newTodayTodoId();
      seen.add(todo.id);
      unique.push(todo);
    }
    const completedHistory = history.filter(x => x.archiveReason === 'completed').slice(-200);
    const removedHistory = history.filter(x => x.archiveReason !== 'completed').slice(-100);
    return { schemaVersion: 3, todos: unique, history: [...completedHistory, ...removedHistory] };
  }

  async ensureTodayTargetFile() {
    const path = this.settings.todayTargetFile;
    let f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) {
      await this.ensureFolder(path.split('/').slice(0, -1).join('/'));
      f = await this.app.vault.create(path, '# 目标计划\n\n');
    }
    return f;
  }

  async migrateTodayStateFromMarkdown() {
    const f = await this.ensureTodayTargetFile();
    const text = await this.app.vault.read(f);
    const todos = [];
    const now = new Date().toISOString();
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (!m) continue;
      let title = m[2].trim();
      if (!title) continue;
      let dueAt = null;
      const dueMatch = title.match(/\s+📅\s*(\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?)\s*$/);
      if (dueMatch) {
        const d = new Date(dueMatch[1].replace(' ', 'T'));
        if (!Number.isNaN(d.getTime())) dueAt = d.toISOString();
        title = title.slice(0, dueMatch.index).trim();
      }
      const completed = m[1].toLowerCase() === 'x';
      todos.push({
        id: this.newTodayTodoId(), text: title, note: '', completed,
        completedAt: completed ? now : null, createdAt: now, dueAt, remindedAt: null
      });
    }
    return { schemaVersion: 3, todos, history: [] };
  }

  async readTodayStateFile(path) {
    try {
      if (!(await this.app.vault.adapter.exists(path))) return null;
      const raw = await this.app.vault.adapter.read(path);
      return this.sanitizeTodayState(JSON.parse(raw));
    } catch (e) {
      console.warn(`Atrium: failed to read ${path}`, e);
      return null;
    }
  }

  async getTodayState(forceReload = false) {
    if (this._todayState && !forceReload) return this._todayState;
    let state = await this.readTodayStateFile(this.settings.todayTargetStatePath);
    if (!state) state = await this.readTodayStateFile(this.settings.todayTargetBackupPath);
    if (!state) {
      state = await this.migrateTodayStateFromMarkdown();
      this._todayState = state;
      await this.saveTodayState({ backup: false });
      return this._todayState;
    }
    this._todayState = this.sanitizeTodayState(state);
    return this._todayState;
  }

  markdownGoalDate(todo) {
    if (!todo || !todo.dueAt) return '';
    const parsed = this.readDue(todo.dueAt, todo.remind !== false);
    if (!parsed) return '';
    const d = parsed.date;
    const pad = n => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
    if (todo.remind === false) return date;
    return `${date} ${pad(parsed.hour)}:${pad(parsed.minute)}`;
  }

  async syncTodayTargetMarkdown() {
    const state = this._todayState || await this.getTodayState();
    const f = await this.ensureTodayTargetFile();
    const lines = ['# 目标计划', '', '> 此文件是 Home「目标计划」的可读镜像。目标的日期、完成状态、顺序与历史记录由 Atrium 插件维护。', ''];
    for (const todo of state.todos) {
      const due = todo.dueAt ? ` 📅 ${this.markdownGoalDate(todo)}` : '';
      lines.push(`- [${todo.completed ? 'x' : ' '}] ${todo.text}${due}`);
    }
    lines.push('');
    await this.app.vault.modify(f, lines.join('\n'));
  }

  async saveTodayState(options = {}) {
    const state = this.sanitizeTodayState(this._todayState || { schemaVersion: 3, todos: [], history: [] });
    this._todayState = state;
    const adapter = this.app.vault.adapter;
    const currentPath = this.settings.todayTargetStatePath;
    const backupPath = this.settings.todayTargetBackupPath;
    try {
      if (options.backup !== false && await adapter.exists(currentPath)) {
        try { await adapter.write(backupPath, await adapter.read(currentPath)); } catch (_) {}
      }
      await adapter.write(currentPath, JSON.stringify(state, null, 2));
      await this.syncTodayTargetMarkdown();
      return true;
    } catch (e) {
      console.error('Atrium: failed to save goals', e);
      new Notice('目标保存失败');
      return false;
    }
  }

  async getTodayTodos() {
    const state = await this.getTodayState();
    return state.todos;
  }

  async addTodayTarget(text, due = null) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    const schedule = this.normalizeSchedule(due);
    const state = await this.getTodayState();
    state.todos.push({
      id: this.newTodayTodoId(), text: clean, note: '', completed: false,
      completedAt: null, createdAt: new Date().toISOString(),
      dueAt: schedule ? schedule.dueAt : null,
      remind: schedule ? schedule.remind : true,
      remindedAt: null
    });
    return this.saveTodayState();
  }

  async setTodayTodoCompleted(id, completed) {
    const state = await this.getTodayState();
    const todo = state.todos.find(x => x.id === id);
    if (!todo || todo.completed === Boolean(completed)) return false;
    todo.completed = Boolean(completed);
    todo.completedAt = todo.completed ? new Date().toISOString() : null;
    return this.saveTodayState();
  }

  async editTodayTodo(id, patch) {
    const state = await this.getTodayState();
    const todo = state.todos.find(x => x.id === id);
    if (!todo) return false;
    const nextText = typeof patch === 'string' ? patch.trim() : String(patch?.text || '').trim();
    if (!nextText) return false;
    const schedule = typeof patch === 'string' ? { dueAt: todo.dueAt, remind: todo.remind !== false } : this.normalizeSchedule(patch?.dueAt);
    const nextDue = schedule ? schedule.dueAt : null;
    const nextRemind = schedule ? schedule.remind : true;
    const dueChanged = (todo.dueAt || null) !== (nextDue || null) || Boolean(todo.remind === false) !== Boolean(nextRemind === false);
    todo.text = nextText;
    todo.dueAt = nextDue;
    todo.remind = nextRemind;
    if (dueChanged) todo.remindedAt = null;
    return this.saveTodayState();
  }

  async archiveTodayTodo(id) {
    const state = await this.getTodayState();
    const index = state.todos.findIndex(x => x.id === id);
    if (index < 0) return false;
    const [todo] = state.todos.splice(index, 1);
    state.history.push(Object.assign({}, todo, {
      historyId: this.newHistoryId(),
      archivedAt: new Date().toISOString(),
      archiveReason: todo.completed ? 'completed' : 'removed'
    }));
    const completed = state.history.filter(x => x.archiveReason === 'completed');
    const removed = state.history.filter(x => x.archiveReason !== 'completed');
    if (completed.length > 200) {
      const keep = new Set(completed.slice(-200).map(x => x.historyId));
      state.history = state.history.filter(x => x.archiveReason !== 'completed' || keep.has(x.historyId));
    }
    if (removed.length > 100) {
      const keep = new Set(removed.slice(-100).map(x => x.historyId));
      state.history = state.history.filter(x => x.archiveReason === 'completed' || keep.has(x.historyId));
    }
    return this.saveTodayState();
  }

  async permanentlyDeleteHistoryItem(historyId) {
    const state = await this.getTodayState();
    const index = state.history.findIndex(x => x.historyId === historyId);
    if (index < 0) return false;
    state.history.splice(index, 1);
    const ok = await this.saveTodayState();
    if (ok) new Notice('记录已永久删除');
    return ok;
  }

  async restoreGoalFromHistory(historyId) {
    const state = await this.getTodayState();
    const index = state.history.findIndex(x => x.historyId === historyId);
    if (index < 0) return false;
    const [item] = state.history.splice(index, 1);
    const restored = this.sanitizeTodayTodo(item);
    if (!restored) return false;
    restored.id = state.todos.some(x => x.id === restored.id) ? this.newTodayTodoId() : restored.id;
    restored.remindedAt = null;
    state.todos.push(restored);
    const ok = await this.saveTodayState();
    if (ok) {
      new Notice(`已恢复目标：${restored.text}`);
      await this.refreshOpenHomeGoalLists();
    }
    return ok;
  }

  async moveTodayTodo(id, targetId, after = false) {
    if (!id || !targetId || id === targetId) return false;
    const state = await this.getTodayState();
    const sourceIndex = state.todos.findIndex(x => x.id === id);
    if (sourceIndex < 0) return false;
    const [source] = state.todos.splice(sourceIndex, 1);
    let targetIndex = state.todos.findIndex(x => x.id === targetId);
    if (targetIndex < 0) { state.todos.splice(sourceIndex, 0, source); return false; }
    if (after) targetIndex += 1;
    state.todos.splice(targetIndex, 0, source);
    return this.saveTodayState();
  }

  async moveTodayTodoToEnd(id) {
    const state = await this.getTodayState();
    const index = state.todos.findIndex(x => x.id === id);
    if (index < 0 || index === state.todos.length - 1) return false;
    const [todo] = state.todos.splice(index, 1);
    state.todos.push(todo);
    return this.saveTodayState();
  }

  async moveTodayTodoByOffset(id, offset) {
    const state = await this.getTodayState();
    const oldIndex = state.todos.findIndex(x => x.id === id);
    if (oldIndex < 0) return false;
    const newIndex = Math.max(0, Math.min(state.todos.length - 1, oldIndex + offset));
    if (newIndex === oldIndex) return false;
    const [todo] = state.todos.splice(oldIndex, 1);
    state.todos.splice(newIndex, 0, todo);
    return this.saveTodayState();
  }

  formatGoalDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const isTomorrow = d.getFullYear() === tomorrow.getFullYear() && d.getMonth() === tomorrow.getMonth() && d.getDate() === tomorrow.getDate();
    const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    if (sameDay) return `今天 ${time}`;
    if (isTomorrow) return `明天 ${time}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth()+1}月${d.getDate()}日 ${time}`;
    return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${time}`;
  }

  formatGoalDue(todo) {
    if (!todo || !todo.dueAt) return '';
    const remind = todo.remind !== false;
    const parsed = this.readDue(todo.dueAt, remind);
    if (!parsed) return '';
    const d = parsed.date;
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const isTomorrow = d.getFullYear() === tomorrow.getFullYear() && d.getMonth() === tomorrow.getMonth() && d.getDate() === tomorrow.getDate();
    const label = sameDay ? '今天' : isTomorrow ? '明天' : d.getFullYear() === now.getFullYear() ? `${d.getMonth()+1}月${d.getDate()}日` : `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;
    if (!remind) return label;
    const time = `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`;
    return `${label} ${time}`;
  }

  goalDueStatus(todo) {
    if (!todo.dueAt) return null;
    const d = new Date(todo.dueAt);
    if (Number.isNaN(d.getTime())) return null;
    if (!todo.completed && d.getTime() < Date.now()) return 'overdue';
    return 'scheduled';
  }

  async checkGoalReminders() {
    const state = await this.getTodayState();
    const now = Date.now();
    let changed = false;
    for (const todo of state.todos) {
      if (todo.completed || !todo.dueAt || todo.remindedAt || todo.remind === false) continue;
      const due = new Date(todo.dueAt).getTime();
      if (!Number.isNaN(due) && due <= now) {
        todo.remindedAt = new Date().toISOString();
        changed = true;
        await this.showGoalReminder(todo);
      }
    }
    if (changed) {
      await this.saveTodayState();
      await this.refreshOpenHomeGoalLists();
    }
  }

  async refreshOpenHomeGoalLists() {
    document.querySelectorAll('.atrium .js-target-list').forEach(el => {
      this.refreshTodayTargetList(el).catch(() => {});
    });
  }

  isVideoBackground(name) {
    return /\.(mp4|webm|mov)$/i.test(String(name || ''));
  }

  clearHomeVideo(wrap) {
    if (!wrap) return;
    wrap.querySelectorAll('.js-home-video').forEach(node => {
      try { node.pause(); } catch (_) {}
      node.remove();
    });
    wrap.querySelectorAll('.js-home-video-shell').forEach(node => node.remove());
    wrap.removeClass('has-video-bg');
  }

  normalizeBackgroundCrop(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const w = Number(raw.w);
    const h = Number(raw.h);
    if (![x, y, w, h].every(n => Number.isFinite(n)) || w <= 0 || h <= 0) return null;
    return {
      x: Math.min(0.98, Math.max(0, x)),
      y: Math.min(0.98, Math.max(0, y)),
      w: Math.min(1, Math.max(0.02, w)),
      h: Math.min(1, Math.max(0.02, h))
    };
  }

  // 背景/hero 的高度统一在 JS 里算，而不是交给 CSS 的 aspect-ratio：
  // aspect-ratio 与 max-height 同时存在时，浏览器会按比例算高再夹到上限，
  // 宽度不变 → 比例被破坏，画面反而被压扁。这里显式算「宽度 / 比例，再夹上限」。
  heroGeometry(width) {
    const ratio = 2.815;           // 设计稿 1464 : 520
    const maxH = 720;
    const w = Math.max(0, width || 0);
    if (!w) return { width: w, height: 170 };
    // 下限不再是固定 260px：宽 < 732px 后高度会卡住、宽度继续缩，背景带相对被拉高，
    // 极窄窗下甚至比整屏还高，看起来像「背景被挤压」。改成随宽收缩的下限，
    // 保证小窗也维持接近设计稿的比例，同时不低于紧凑排版所需的高度。
    const floor = Math.min(260, Math.max(170, Math.round(w * 0.42)));
    return { width: w, height: Math.round(Math.min(maxH, Math.max(floor, w / ratio))) };
  }

  // 背景带与视频框共用同一次测量。
  // 之前 applyHeroGeometry 量 wrap.clientWidth、layoutHomeVideoCrop 又量 shell.clientWidth，
  // 两次测量之间只要布局动过一步，两层的宽高就会错开，极窄窗下表现为背景右侧露底色。
  // 现在只量一次，宽高由这一次结果同时决定，并把它返回给视频布局复用。
  syncHeroBox(wrap) {
    if (!wrap || !wrap.isConnected) return null;
    // 壳才是视频真正的裁切盒；没有壳时退回背景层自身。
    const shell = wrap.querySelector('.js-home-video-shell');
    const host = shell || wrap;
    // 取容器自身宽度（通边后即窗格宽度，含滚动条槽），这是背景实际铺开的宽度。
    const width = Math.max(0, host.clientWidth || 0);
    if (!width) return null;
    const { height } = this.heroGeometry(width);
    wrap.style.setProperty('--atrium-hero-h', `${height}px`);
    // 往共同的页面容器上也写一份，确保背景层与 hero 共用同一个高度变量。
    const page = wrap.closest('.markdown-preview-view');
    if (page) page.style.setProperty('--atrium-hero-h', `${height}px`);
    return { width, height, shell };
  }

  // 把算好的高度写到容器上，::before / 视频壳 / hero 三处共用同一个值。
  applyHeroGeometry(wrap) {
    this.syncHeroBox(wrap);
  }

  // 覆盖自检：视频的内联盒必须完整盖住壳。
  // 内核 app.css 里有 `img, video { max-width: 100% }`：一旦它把超出壳的 drawW
  // 夹回 100%，left 的负偏移仍然生效，画面就整体左移、右侧留一条底色。
  // 这正是极窄窗「背景往左缩、右边一条白条」的成因，所以写完样式必须量一次 rect 兜底。
  verifyHeroCoverage(video, shell) {
    if (!video || !shell) return true;
    const v = video.getBoundingClientRect();
    const s = shell.getBoundingClientRect();
    const eps = 0.5;
    const covered = v.left <= s.left + eps && v.top <= s.top + eps &&
      v.right >= s.right - eps && v.bottom >= s.bottom - eps;
    if (covered) return true;
    // 兜底不用 px 盒：100% + cover 的覆盖关系由浏览器保证，不会再被 max-width 夹断。
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.left = '0';
    video.style.top = '0';
    video.style.objectFit = 'cover';
    video.style.objectPosition = this.heroObjectPosition();
    return false;
  }

  // 无裁切 / 兜底时统一用同一组 cover 参数，避免两条分支给出不同的取景。
  heroObjectPosition() {
    return 'center 28%';
  }

  layoutHomeVideoCrop(wrap) {
    if (!wrap || !wrap.isConnected) return;
    // 高度与视频框必须出自同一次测量：syncHeroBox 先写 --atrium-hero-h，
    // 再把同一个壳交回来，随后量的 shellW/shellH 就是新高度，不会用到旧值。
    const box = this.syncHeroBox(wrap);
    const shell = box && box.shell;
    const video = wrap.querySelector('.js-home-video');
    if (!shell || !video) return;
    const vw = video.videoWidth || 0;
    const vh = video.videoHeight || 0;
    // 壳的 clientWidth/Height 才是裁切盒的真实尺寸；量不到时退回同一次测量的结果。
    const shellW = shell.clientWidth || (box && box.width) || 0;
    const shellH = shell.clientHeight || (box && box.height) || 0;
    if (!vw || !vh || !shellW || !shellH) {
      // 元数据或尺寸还没就绪。以前这里直接 return，视频会停在 CSS 默认尺寸上，
      // 表现为「首次打开背景缩成左上角一个小方块」。改为排一次重试，
      // 等 loadeddata 或下一帧再量。
      this.scheduleVideoRelayout(wrap);
      return;
    }
    const crop = this.normalizeBackgroundCrop(this.settings.homeBackgroundCrop);
    if (!crop) {
      video.style.left = '0';
      video.style.top = '0';
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'cover';
      video.style.objectPosition = this.heroObjectPosition();
      return;
    }
    // 裁切区域在源视频里的像素尺寸
    const cw = Math.max(1, crop.w * vw);
    const ch = Math.max(1, crop.h * vh);
    // 关键：取「宽、高两个方向缩放比的较大者」，等价于 object-fit: cover。
    // 以前只按宽度算（shellW / cw），通边后 shellW 是整个窗格宽、而 shellH 仍是
    // 520px 固定高度，宽度算出的 scale 会把画面竖向拉长（脸被拉成竖条）。
    const scale = Math.max(shellW / cw, shellH / ch);
    const drawW = vw * scale;
    const drawH = vh * scale;
    // 裁切区域放大后可能比 shell 大，多出来的部分居中溢出，视觉上才是「cover」而不是「贴左上」。
    const offsetX = -(crop.x * vw) * scale - (cw * scale - shellW) / 2;
    const offsetY = -(crop.y * vh) * scale - (ch * scale - shellH) / 2;
    video.style.objectFit = 'fill';
    video.style.objectPosition = 'center';
    video.style.width = `${drawW}px`;
    video.style.height = `${drawH}px`;
    video.style.left = `${offsetX}px`;
    video.style.top = `${offsetY}px`;
    // 写完立刻量一次：内核的 `img, video { max-width: 100% }` 会把超宽的 drawW
    // 夹回壳宽，但 left 的负偏移照旧生效 —— 画面整体左移、右侧露底色。
    this.verifyHeroCoverage(video, shell);
  }

  // 视频尺寸未就绪时的重排：合并短时间内的多次请求，避免抖动。
  scheduleVideoRelayout(wrap) {
    if (!wrap || !wrap.isConnected) return;
    if (!this._videoRelayoutTimers) this._videoRelayoutTimers = new WeakMap();
    if (this._videoRelayoutTimers.has(wrap)) return;
    const timer = window.setTimeout(() => {
      this._videoRelayoutTimers.delete(wrap);
      if (!wrap.isConnected) return;
      this.layoutHomeVideoCrop(wrap);
    }, 60);
    this._videoRelayoutTimers.set(wrap, timer);
  }

  playHomeVideo(video) {
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    const run = () => { video.play().catch(() => {}); };
    if (video.readyState >= 2) run();
    else video.addEventListener('loadeddata', run, { once: true });
    run();
  }

  resumeHomeVideo(wrap) {
    if (!wrap || !wrap.isConnected) return;
    const video = wrap.querySelector('.js-home-video');
    if (!video) return;
    if (video.paused || video.ended) this.playHomeVideo(video);
  }

  resumeAllHomeVideos() {
    document.querySelectorAll('.atrium, .atrium-hero-surface').forEach(wrap => this.resumeHomeVideo(wrap));
  }

  scheduleHomeVideoResume() {
    if (this._homeVideoResumeTimer) window.clearTimeout(this._homeVideoResumeTimer);
    this.resumeAllHomeVideos();
    this._homeVideoResumeTimer = window.setTimeout(() => {
      this._homeVideoResumeTimer = 0;
      this.resumeAllHomeVideos();
      window.setTimeout(() => this.resumeAllHomeVideos(), 220);
    }, 60);
  }

  backgroundFolder() {
    return normalizePath(`${this.settings.attachmentRoot || PATHS.attachments}/${PATHS.studio}/Home`);
  }

  applyBackground(wrap) {
    if (!wrap) return;
    const path = normalizePath(this.settings.homeBackgroundPath || '');
    const f = path ? this.app.vault.getAbstractFileByPath(path) : null;
    if (!(f instanceof TFile)) {
      this.clearHomeVideo(wrap);
      wrap.style.removeProperty('--atrium-home-image');
      return;
    }
    const src = this.app.vault.getResourcePath(f);
    if (this.isVideoBackground(f.path)) {
      wrap.style.removeProperty('--atrium-home-image');
      wrap.addClass('has-video-bg');
      let video = wrap.querySelector('.js-home-video');
      let shell = wrap.querySelector('.js-home-video-shell');
      if (video && shell && video.dataset.bgPath === f.path) {
        if (!video.src) video.src = src;
        this.layoutHomeVideoCrop(wrap);
        this.playHomeVideo(video);
        return;
      }
      this.clearHomeVideo(wrap);
      wrap.addClass('has-video-bg');
      shell = wrap.createDiv({ cls: 'js-home-video-shell' });
      video = shell.createEl('video', { cls: 'js-home-video' });
      video.dataset.bgPath = f.path;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('autoplay', '');
      video.setAttribute('loop', '');
      video.setAttribute('aria-hidden', 'true');
      video.preload = 'auto';
      video.src = src;
      const relayout = () => this.layoutHomeVideoCrop(wrap);
      video.addEventListener('loadedmetadata', relayout);
      video.addEventListener('loadeddata', relayout);
      video.addEventListener('pause', () => {
        if (!video.isConnected || !wrap.isConnected) return;
        window.setTimeout(() => {
          if (video.isConnected && wrap.isConnected && video.paused) this.playHomeVideo(video);
        }, 100);
      });
      this.layoutHomeVideoCrop(wrap);
      this.playHomeVideo(video);
      return;
    }
    this.clearHomeVideo(wrap);
    wrap.style.setProperty('--atrium-home-image', `url("${src}")`);
  }

  applyHeroTone(wrap) {
    if (!wrap) return;
    const dark = this.settings.homeHeroTone === 'dark';
    // 保留 class：给 CSS 里其它依赖 .is-hero-dark 的细节（按钮、面包屑）用。
    wrap.toggleClass('is-hero-dark', dark);
    const page = wrap.closest && wrap.closest('.markdown-preview-view');
    if (page) page.toggleClass('is-hero-dark', dark);

    const paint = () => {
      // 关键：颜色直接写成内联样式，不依赖任何 CSS 规则。
      // 插件 styles.css 不会热加载，新加的规则没重载就根本不生效；
      // 内联样式优先级最高且随 DOM 立即生效，能保证看得见变化。
      const ink = dark ? '#1c2126' : '#ffffff';
      const inkSoft = dark ? 'rgba(22,26,30,.78)' : 'rgba(255,255,255,.82)';
      const inkMeta = dark ? 'rgba(22,26,30,.72)' : 'rgba(255,255,255,.78)';
      // 「怎么用」图标与文字同深浅：它是个 <button>，内核 app.css 的
      // `button:not(.clickable-icon){color:var(--text-color)}` 特异性高于插件里的裸类名，
      // 不写内联就会被固定成主题正文色（深色），压在深色背景上几乎看不见。
      const inkIcon = dark ? 'rgba(28,33,38,.88)' : 'rgba(255,255,255,.9)';
      const shadow = dark ? 'none' : '0 2px 18px rgba(0,0,0,.3)';

      const roots = [wrap];
      if (page && page !== wrap) roots.push(page);
      // 兜底：若 closest 没拿到页面容器（不同 Obsidian 版本 DOM 层级有差异），
      // 直接以文档为根扫一遍，保证 hero 一定能被着色。
      if (!page) roots.push(document);
      let hit = 0;
      for (const root of roots) {
        root.querySelectorAll('.js-hero h1').forEach(el => {
          el.style.color = ink;
          el.style.textShadow = shadow;
          hit++;
        });
        root.querySelectorAll('.js-kicker').forEach(el => { el.style.color = inkSoft; });
        root.querySelectorAll('.js-date-day').forEach(el => {
          el.style.color = dark ? ink : '#fff';
          el.style.textShadow = shadow;
        });
        root.querySelectorAll('.js-hero-date').forEach(el => { el.style.color = dark ? ink : '#fff'; });
        root.querySelectorAll('.js-date-meta').forEach(el => { el.style.color = inkMeta; });
        root.querySelectorAll('.js-help-btn').forEach(el => { el.style.color = inkIcon; });
      }
      return hit;
    };

    // 调用时机常常早于 hero 元素出现，所以这一次大概率扫不到任何节点，
    // 必须补几次延时重试，否则表现为「设置存了、菜单勾了，但文字颜色纹丝不动」。
    if (paint() > 0) return;
    for (const delay of [30, 120, 320, 700, 1200, 2000]) {
      window.setTimeout(() => {
        if (wrap && wrap.isConnected) paint();
      }, delay);
    }
  }

  // 自愈用的低成本补色：只在 hero 颜色与当前设置不一致时才写样式。
  paintHeroToneIfMissing(wrap) {
    if (!wrap || !wrap.isConnected) return;
    const want = this.settings.homeHeroTone === 'dark';
    const hero = wrap.querySelector('.js-hero h1');
    if (!hero) return;
    const cur = (hero.style.color || '').toLowerCase();
    const wantColor = want ? '#1c2126' : '#ffffff';
    if (cur === wantColor) return;
    this.applyHeroTone(wrap);
  }

  // 背景相关的右键菜单。
  showBackgroundMenu(evt, wrap) {
    const menu = new Menu();
    const tone = this.settings.homeHeroTone === 'dark' ? 'dark' : 'light';
    menu.addItem(item => item.setTitle('更换背景').setIcon('image-plus').onClick(() => {
      window.setTimeout(() => { this.pickHomeBackground(wrap).catch(() => {}); }, 30);
    }));
    menu.addItem(item => item.setTitle('浅色文字').setIcon('sun').setChecked(tone === 'light')
      .onClick(() => this.setHeroTone(wrap, 'light')));
    menu.addItem(item => item.setTitle('深色文字').setIcon('moon').setChecked(tone === 'dark')
      .onClick(() => this.setHeroTone(wrap, 'dark')));
    menu.showAtMouseEvent(evt);
  }

  // 把背景/文字色同步到所有已渲染的工作台实例，让 DOM 跟上设置。
  syncHeroSurfaces() {
    const wraps = new Set(this.heroSurfaceNodes());
    for (const wrap of wraps) {
      this.applyBackground(wrap);
      this.applyHeroTone(wrap);
      const video = wrap.querySelector('.js-home-video');
      if (video) {
        this.layoutHomeVideoCrop(wrap);
        this.playHomeVideo(video);
      }
    }
  }

  // 真正承载背景的层：工作台的独立 surface。
  // 旧的 .atrium::before 已停用（背景改挂到滚动容器上），
  // 因此同步范围排除内容层，避免重复创建被隐藏的视频壳。
  heroSurfaceNodes() {
    const nodes = [];
    for (const el of document.querySelectorAll('.atrium-hero-surface')) {
      if (el && el.isConnected) nodes.push(el);
    }
    // 兜底：只装了旧版布局、没有 surface 的实例，仍用内容层自己画。
    for (const el of document.querySelectorAll('.atrium')) {
      if (!el || !el.isConnected) continue;
      const page = el.closest('.markdown-preview-view');
      if (page && page.querySelector('.atrium-hero-surface')) continue;
      nodes.push(el);
    }
    return nodes;
  }

  syncStaleHeroSurfaces() {
    const wantPath = normalizePath(this.settings.homeBackgroundPath || '');
    const wantVideo = wantPath ? this.isVideoBackground(wantPath) : false;
    for (const wrap of this.heroSurfaceNodes()) {
      if (!wrap || !wrap.isConnected) continue;
      // 文字色是纯 class/内联样式，成本极低，每次都对齐，避免被别处的重绘带歪。
      this.applyHeroTone(wrap);

      const video = wrap.querySelector('.js-home-video');
      if (wantVideo) {
        // 需要视频：没有视频元素、或指向的还是旧文件，都要重建。
        if (!video || video.dataset.bgPath !== wantPath) {
          this.applyBackground(wrap);
        }
        const v = wrap.querySelector('.js-home-video');
        if (v) {
          this.layoutHomeVideoCrop(wrap);
          this.playHomeVideo(v);
        }
        continue;
      }
      // 需要图片（或没有背景）：残留视频就清掉，图片变量交给 applyBackground 校正。
      if (video) this.applyBackground(wrap);
    }
  }

  async setHeroTone(wrap, tone) {
    this.settings.homeHeroTone = tone === 'dark' ? 'dark' : 'light';
    await this.saveData(this.settings);
    // 不只改被点的那一处：两个页面是同一份状态的两个外观。
    this.syncHeroSurfaces();
  }

  heroCropAspect(wrap) {
    // 必须与真正渲染时的宽高比一致，否则选出来的裁切区域和看到的画面对不上。
    // 宽度取容器实际宽度（背景是通边的），高度用 heroGeometry 同一套算法。
    const width = Math.max(360, (wrap && wrap.clientWidth) || 960);
    const { height } = this.heroGeometry(width);
    return width / height;
  }

  pickBackgroundFile() {
    return new Promise(resolve => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      document.body.appendChild(input);
      const cleanup = () => { try { input.remove(); } catch (_) {} };
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        cleanup();
        resolve(file || null);
      }, { once: true });
      input.addEventListener('cancel', () => { cleanup(); resolve(null); }, { once: true });
      input.click();
    });
  }

  backgroundExtFromFile(file) {
    const name = String((file && file.name) || '');
    const m = name.match(/\.([a-z0-9]+)$/i);
    if (m) return m[1].toLowerCase();
    const type = String((file && file.type) || '');
    if (type.includes('webm')) return 'webm';
    if (type.includes('quicktime')) return 'mov';
    if (type.includes('mp4') || type.includes('mpeg')) return 'mp4';
    if (type.includes('png')) return 'png';
    if (type.includes('webp')) return 'webp';
    if (type.includes('gif')) return 'gif';
    return 'jpg';
  }

  async pickHomeBackground(wrap) {
    this._suspendDashRefresh = true;
    try {
      await new Promise(resolve => window.setTimeout(resolve, 30));
      const file = await this.pickBackgroundFile();
      if (!file) return;
      const folder = this.backgroundFolder();
      await this.ensureFolder(folder);
      const isVideo = this.isVideoBackground(file.name) || /^video\//i.test(file.type || '');
      const host = (wrap && wrap.isConnected) ? wrap : document.querySelector('.atrium');
      const modal = new AtriumBackgroundCropModal(this.app, file, this.heroCropAspect(host), { video: isVideo });
      modal.open();
      const result = await modal.promise;
      if (!result) return;
      let targetPath = '';
      if (isVideo) {
        const ext = this.backgroundExtFromFile(file);
        targetPath = normalizePath(`${folder}/Home-Background-${this.stamp()}.${ext}`);
        await this.app.vault.createBinary(targetPath, await file.arrayBuffer());
        this.settings.homeBackgroundCrop = this.normalizeBackgroundCrop(result.crop);
      } else {
        const blob = result.blob || result;
        if (!blob) return;
        targetPath = normalizePath(`${folder}/Home-Background-${this.stamp()}.jpg`);
        await this.app.vault.createBinary(targetPath, await blob.arrayBuffer());
        this.settings.homeBackgroundCrop = null;
      }
      this.settings.homeBackgroundPath = targetPath;
      await this.saveData(this.settings);
      // 一次改动同步到所有已打开的工作台页面。
      this.syncHeroSurfaces();
      // 清理旧背景必须「先同步、后删除」并延后一拍：
      // trash 会触发 vault.on('delete') → scheduleDynamicRefresh，若与同步挤在同一帧，
      // 重绘会带着旧路径把刚换好的背景冲掉（表现为「第二次换背景只有一页生效」）。
      window.setTimeout(() => {
        this.sweepOldBackgrounds().catch(() => {});
      }, 400);
      new Notice('背景已更换');
    } catch (e) {
      console.error('Atrium background change failed', e);
      new Notice('背景更换失败');
    } finally {
      this.endDashSuspend(500);
    }
  }

  createAction(parent, label, icon, fn, cls = '') {
    const b = parent.createEl('button', { cls: `js-action ${cls}`.trim(), attr: { type: 'button' } });
    if (icon) {
      const i = b.createSpan({ cls: icon === 'plus' ? 'js-icon is-plus' : 'js-icon' });
      setIcon(i, icon);
    }
    b.createSpan({ text: label });
    b.addEventListener('click', async evt => {
      evt.preventDefault(); evt.stopPropagation();
      try { await fn(evt); }
      catch (e) { console.error(`Atrium action failed: ${label}`, e); new Notice('操作失败，请重试'); }
    });
    return b;
  }

  createCard(parent, title, icon, cls = '') {
    const c = parent.createDiv({ cls: `js-card ${cls}`.trim() });
    const h = c.createDiv({ cls: 'js-card-head' });
    const t = h.createDiv({ cls: 'js-card-title' });
    if (icon) { const i = t.createSpan({ cls: 'js-icon' }); setIcon(i, icon); }
    t.createSpan({ text: title });
    return c;
  }

  addGoalHistoryButton(card) {
    const head = card.querySelector('.js-card-head');
    if (!head) return;
    const btn = head.createEl('button', { cls: 'js-card-head-action', attr: { type: 'button', 'aria-label': '计划记录（近期完成 / 回收站）' } });
    setIcon(btn, 'history');
    btn.addEventListener('click', evt => {
      evt.preventDefault(); evt.stopPropagation();
      new AtriumGoalHistoryModal(this.app, this).open();
    });
  }

  clearTodayDropIndicators(listEl) {
    listEl.querySelectorAll('.js-task-row').forEach(el => {
      el.removeClass('drop-before'); el.removeClass('drop-after'); el.removeClass('dragging');
    });
  }

  async refreshTodayTargetList(listEl) {
    listEl.empty();
    const todos = await this.getTodayTodos();
    if (!todos.length) {
      listEl.createDiv({ cls: 'js-empty', text: '还没有目标。没有日期的目标会一直保留。' });
      return;
    }
    for (const todo of todos) this.renderTodayTodoRow(listEl, todo);
    listEl.ondragover = evt => {
      if (!this._todayDragId) return;
      evt.preventDefault();
      if (evt.target === listEl && evt.dataTransfer) evt.dataTransfer.dropEffect = 'move';
    };
    listEl.ondrop = async evt => {
      if (!this._todayDragId || evt.target !== listEl) return;
      evt.preventDefault();
      const source = this._todayDragId; this._todayDragId = null;
      await this.moveTodayTodoToEnd(source);
      await this.refreshTodayTargetList(listEl);
    };
  }

  renderTodayTodoRow(listEl, todo) {
    const status = this.goalDueStatus(todo);
    const row = listEl.createDiv({ cls: `js-task-row ${todo.completed ? 'completed' : ''} ${status === 'overdue' ? 'overdue' : ''}`.trim() });
    row.dataset.todoId = todo.id;
    row.tabIndex = 0;

    const cb = row.createEl('input', { type: 'checkbox', cls: 'js-task-check' });
    cb.checked = Boolean(todo.completed);
    cb.setAttribute('aria-label', todo.completed ? `恢复目标：${todo.text}` : `完成目标：${todo.text}`);
    cb.addEventListener('click', evt => evt.stopPropagation());
    cb.addEventListener('change', async () => {
      if (await this.setTodayTodoCompleted(todo.id, cb.checked)) {
        todo.completed = cb.checked;
        todo.completedAt = cb.checked ? new Date().toISOString() : null;
        row.toggleClass('completed', cb.checked);
        row.toggleClass('overdue', !cb.checked && this.goalDueStatus(todo) === 'overdue');
        cb.setAttribute('aria-label', cb.checked ? `恢复目标：${todo.text}` : `完成目标：${todo.text}`);
      }
    });

    const textWrap = row.createDiv({ cls: 'js-task-text' });
    const titleEl = textWrap.createDiv({ cls: 'js-row-title', text: todo.text });
    titleEl.setAttribute('title', '双击编辑目标与时间');
    titleEl.addEventListener('dblclick', evt => { evt.preventDefault(); evt.stopPropagation(); this.openGoalEdit(todo, listEl); });
    if (todo.dueAt) {
      const meta = textWrap.createDiv({ cls: `js-goal-due ${status === 'overdue' ? 'overdue' : ''}`.trim() });
      const icon = meta.createSpan({ cls: 'js-goal-due-icon' }); setIcon(icon, status === 'overdue' ? 'circle-alert' : (todo.remind === false ? 'calendar' : 'calendar-clock'));
      meta.createSpan({ text: `${status === 'overdue' ? '逾期 · ' : ''}${this.formatGoalDue(todo)}` });
    }

    const actions = row.createDiv({ cls: 'js-task-actions' });
    const editBtn = actions.createEl('button', { cls: 'js-task-icon-btn', attr: { type: 'button', 'aria-label': '编辑目标与时间' } });
    setIcon(editBtn, 'pencil');
    editBtn.addEventListener('click', evt => { evt.preventDefault(); evt.stopPropagation(); this.openGoalEdit(todo, listEl); });
    const archiveText = todo.completed ? '移入近期完成（可恢复）' : '移入回收站（可恢复）';
    const archiveBtn = actions.createEl('button', { cls: 'js-task-icon-btn', attr: { type: 'button', 'aria-label': archiveText } });
    setIcon(archiveBtn, todo.completed ? 'archive-restore' : 'trash');
    archiveBtn.addEventListener('click', async evt => {
      evt.preventDefault(); evt.stopPropagation();
      if (await this.archiveTodayTodo(todo.id)) {
        await this.refreshTodayTargetList(listEl);
        new Notice(todo.completed ? '已移入完成记录，可在目标记录中恢复' : '已移入目标记录，可随时恢复');
      }
    });

    const handle = row.createDiv({ cls: 'js-drag-handle', attr: { draggable: 'true', 'aria-label': '拖动排序' } });
    setIcon(handle, 'grip-vertical');
    handle.addEventListener('mousedown', evt => evt.stopPropagation());
    handle.addEventListener('dragstart', evt => {
      this._todayDragId = todo.id; row.addClass('dragging');
      if (evt.dataTransfer) { evt.dataTransfer.effectAllowed = 'move'; try { evt.dataTransfer.setData('text/plain', todo.id); } catch (_) {} }
    });
    handle.addEventListener('dragend', () => { this._todayDragId = null; this.clearTodayDropIndicators(listEl); });

    row.addEventListener('dragover', evt => {
      if (!this._todayDragId || this._todayDragId === todo.id) return;
      evt.preventDefault();
      const rect = row.getBoundingClientRect();
      const after = evt.clientY > rect.top + rect.height / 2;
      row.toggleClass('drop-before', !after); row.toggleClass('drop-after', after);
      if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'move';
    });
    row.addEventListener('dragleave', evt => {
      if (evt.relatedTarget && row.contains(evt.relatedTarget)) return;
      row.removeClass('drop-before'); row.removeClass('drop-after');
    });
    row.addEventListener('drop', async evt => {
      if (!this._todayDragId || this._todayDragId === todo.id) return;
      evt.preventDefault(); evt.stopPropagation();
      const rect = row.getBoundingClientRect();
      const after = evt.clientY > rect.top + rect.height / 2;
      const source = this._todayDragId; this._todayDragId = null;
      this.clearTodayDropIndicators(listEl);
      await this.moveTodayTodo(source, todo.id, after);
      await this.refreshTodayTargetList(listEl);
    });

    row.addEventListener('keydown', async evt => {
      if (evt.target instanceof HTMLInputElement || evt.target instanceof HTMLButtonElement) return;
      if (evt.key === ' ' && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
        evt.preventDefault(); cb.checked = !cb.checked; cb.dispatchEvent(new Event('change')); return;
      }
      if (evt.key === 'Enter' || evt.key === 'F2') { evt.preventDefault(); this.openGoalEdit(todo, listEl); return; }
      if (evt.key === 'Delete') { evt.preventDefault(); if (await this.archiveTodayTodo(todo.id)) await this.refreshTodayTargetList(listEl); return; }
      if ((evt.ctrlKey || evt.metaKey) && (evt.key === 'ArrowUp' || evt.key === 'ArrowDown')) {
        evt.preventDefault();
        const offset = evt.key === 'ArrowUp' ? -1 : 1;
        if (await this.moveTodayTodoByOffset(todo.id, offset)) await this.refreshTodayTargetList(listEl);
      }
    });
  }

  async openGoalEdit(todo, listEl) {
    const modal = new AtriumGoalEditModal(this.app, this, todo);
    modal.open();
    const result = await modal.promise;
    if (!result) return;
    if (result.dueAt && result.dueAt.remind !== false) {
      const allowed = await this.ensureSystemNotificationPermission();
      if (!allowed) new Notice('Windows 系统通知未授权：仍会保留 Obsidian 内提醒与提示音');
    }
    if (await this.editTodayTodo(todo.id, result)) await this.refreshTodayTargetList(listEl);
  }

  async renderTodayTargetEditor(card) {
    this.addGoalHistoryButton(card);
    const editor = card.createDiv({ cls: 'js-target-editor' });
    const input = editor.createEl('input', { type: 'text', cls: 'js-goal-title-input' });
    input.placeholder = '输入目标';
    const dueHost = editor.createDiv({ cls: 'js-goal-date-host' });
    const dueField = this.createDateTimeField(dueHost, null);
    const addBtn = this.createAction(editor, '添加', 'plus', async () => {
      if (!input.value.trim()) return;
      const schedule = dueField.getValue();
      if (schedule && schedule.remind !== false) {
        const allowed = await this.ensureSystemNotificationPermission();
        if (!allowed) new Notice('Windows 系统通知未授权：仍会保留 Obsidian 内提醒与提示音');
      }
      if (await this.addTodayTarget(input.value, schedule)) {
        input.value = '';
        dueField.setValue(null);
        await this.refreshTodayTargetList(listEl);
        input.focus();
      }
    }, 'small primary');
    const listEl = card.createDiv({ cls: 'js-target-list' });
    await this.refreshTodayTargetList(listEl);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } });
  }

  observeDashboardResize(wrap) {
    // IMPORTANT: observe the Obsidian pane, not the dashboard itself.
    // Observing `wrap` creates a feedback loop because responsive classes change
    // the dashboard width, which then changes the observed width again.
    // 观察对象设为滚动容器（.markdown-preview-view）：
    // 两页各看一个不同的宿主时，同一窗口宽度下会有一页晚一拍，
    // 背景高度跟着旧宽度落后，右侧就露出底色。
    const leaf = wrap.closest('.workspace-leaf');
    const host = (leaf && leaf.querySelector('.markdown-preview-view')) ||
      (leaf && leaf.querySelector('.view-content')) ||
      wrap.closest('.markdown-reading-view') ||
      wrap.closest('.markdown-preview-view') ||
      wrap.parentElement || wrap;
    let raf = 0;
    const apply = () => {
      if (!wrap.isConnected) return;
      const rect = host.getBoundingClientRect();
      const width = Math.max(0, rect.width || host.clientWidth || 900);
      wrap.classList.remove('layout-wide', 'layout-medium', 'layout-narrow', 'layout-compact', 'layout-tiny');
      if (width >= 1120) wrap.classList.add('layout-wide');
      else if (width >= 860) wrap.classList.add('layout-medium');
      else if (width >= 650) wrap.classList.add('layout-narrow');
      else if (width >= 460) wrap.classList.add('layout-compact');
      else wrap.classList.add('layout-compact', 'layout-tiny');
      wrap.style.setProperty('--js-pane-width', `${Math.round(width)}px`);
      this.layoutHomeVideoCrop(wrap);
      this.resumeHomeVideo(wrap);
    };
    const schedule = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        apply();
        this.scheduleHomeVideoResume();
      });
    };
    if (this._dashObserver) {
      try { this._dashObserver.disconnect(); } catch (_) {}
    }
    const ro = new ResizeObserver(schedule);
    this._dashObserver = ro;
    ro.observe(host);
    if (!this._dashObserverHooked) {
      this._dashObserverHooked = true;
      this.register(() => {
        try { this._dashObserver && this._dashObserver.disconnect(); } catch (_) {}
        if (raf) cancelAnimationFrame(raf);
      });
    }
    schedule();
    window.setTimeout(schedule, 80);
    window.setTimeout(schedule, 300);
  }

  // 统一重算所有可见背景层。
  // 窗口拉伸、切标签、换文件之后只更新了 --atrium-hero-h，视频框仍停在上一次的 px 值，
  // 两层宽度一旦错开，右侧就会露一条底色。这里让两者强制同帧重算。
  refreshHeroBoxes() {
    for (const wrap of this.heroSurfaceNodes()) {
      if (!wrap || !wrap.isConnected) continue;
      // 后台标签页宽度是 0，量了会把高度算到下限附近，跳过等它显示时再算。
      if (!wrap.clientWidth) continue;
      try { this.layoutHomeVideoCrop(wrap); } catch (_) {}
    }
  }

  scheduleHeroBoxRefresh() {
    if (this._heroBoxRaf) cancelAnimationFrame(this._heroBoxRaf);
    this._heroBoxRaf = requestAnimationFrame(() => {
      this._heroBoxRaf = requestAnimationFrame(() => {
        this._heroBoxRaf = 0;
        this.refreshHeroBoxes();
      });
    });
  }

  installHeroBoxRefresh() {
    this.registerDomEvent(window, 'resize', () => this.scheduleHeroBoxRefresh());
    const again = () => this.scheduleHeroBoxRefresh();
    this.registerEvent(this.app.workspace.on('layout-change', again));
    this.registerEvent(this.app.workspace.on('active-leaf-change', again));
    this.registerEvent(this.app.workspace.on('file-open', again));
    this.registerEvent(this.app.workspace.on('resize', again));
    this.register(() => {
      if (this._heroBoxRaf) cancelAnimationFrame(this._heroBoxRaf);
    });
  }


  showLayer(state) {
    this.boardView = state || null;
    this._dashStamp = (this._dashStamp || 0) + 1;
    const el = this.dashboardEl;
    if (!el || !el.isConnected) return;
    const lower = el.querySelector('.js-layer');
    if (!lower || !lower.isConnected) {
      this.renderDashboard(el).catch(err => console.error('Atrium dashboard failed', err));
      return;
    }
    lower.empty();
    if (this.boardView) this.renderLayer(lower, this.boardView);
    else this.renderHomeLayer(lower).catch(err => console.error('Atrium dashboard failed', err));
  }

  async renderDashboard(el, sourcePath) {
    const stamp = (this._dashStamp = (this._dashStamp || 0) + 1);
    this.dashboardEl = el;
    el.empty();
    const wrap = el.createDiv({ cls: 'atrium' });
    // 记录真实渲染出来的容器，刷新时直接用它，不依赖全局 document（弹出窗口有独立 document）。
    this.trackDashboard(wrap);
    wrap.dataset.jsSig = '';
    this.applyBackground(wrap);
    this.observeDashboardResize(wrap);

    const hero = wrap.createDiv({ cls: 'js-hero' });
    hero.addEventListener('contextmenu', evt => {
      evt.preventDefault();
      evt.stopPropagation();
      this.showBackgroundMenu(evt, wrap);
    });

    const titleBlock = hero.createDiv({ cls: 'js-hero-title' });
    const kickerRow = titleBlock.createDiv({ cls: 'js-kicker-row' });
    kickerRow.createDiv({ cls: 'js-kicker', text: String(this.settings.kicker || '').trim() || 'ATRIUM' });
    const help = kickerRow.createEl('button', { cls: 'js-help-btn', attr: { type: 'button', 'aria-label': '怎么用' } });
    const helpIcon = help.createSpan({ cls: 'js-icon' });
    setIcon(helpIcon, 'help-circle');
    const heading = titleBlock.createDiv({ cls: 'js-hero-heading' });
    heading.createEl('h1', { text: String(this.settings.title || '').trim() || '工作台' });
    help.addEventListener('click', evt => {
      evt.preventDefault();
      evt.stopPropagation();
      this.openGuide('工作台');
    });

    const dateBlock = hero.createDiv({ cls: 'js-hero-date' });
    dateBlock.createDiv({ cls: 'js-date-day', text: new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) });
    dateBlock.createDiv({ cls: 'js-date-meta', text: this.formatWeekday(new Date()) });

    // hero 的标题/日期到这里才建好。着色必须放在这之后 ——
    // 之前提前调用时 DOM 还没有，querySelectorAll 全空，颜色自然染不上，
    // 表现为「设置存下来了、菜单勾也变了，但页面文字不动」。
    this.applyHeroTone(wrap);

    const actions = wrap.createDiv({ cls: 'js-actions' });
    this.createAction(actions, '今日日记', 'calendar-days', () => this.openToday());
    this.createAction(actions, '新建', 'plus', () => this.pickNewType(), 'primary');

    const lower = wrap.createDiv({ cls: 'js-layer' });
    if (stamp !== (this._dashStamp || 0)) return;
    if (this.boardView) this.renderLayer(lower, this.boardView);
    else await this.renderHomeLayer(lower);
  }

  async renderHomeLayer(lower) {
    const stamp = this._dashStamp || 0;
    // 首页不是「某一层」：必须清掉上一层的标记，
    // 否则刷新/自愈会按残留的 layerKind 把「笔记」「这一层」塞进首页。
    this.clearLayerState(lower);
    const entrances = (Array.isArray(this.settings.entrances) ? this.settings.entrances : [])
      .filter(e => e && String(e.status || '').trim());
    if (entrances.length) {
      lower.createDiv({ cls: 'js-section-label', text: '在办' });
      const statusRow = lower.createDiv({ cls: 'js-portals js-status-portals' });
      this.fillStatusPortals(statusRow);
    }

    const blocks = Array.isArray(this.settings.blocks) ? this.settings.blocks : [];
    const runs = [];
    let run = [];
    for (const block of blocks) {
      if (!block || block.enabled === false) continue;
      if (block.id === 'shelf') {
        if (run.length) { runs.push({ type: 'cards', items: run }); run = []; }
        runs.push({ type: 'shelf', block });
      } else if (ATRIUM_BLOCK_IDS.includes(block.id)) {
        run.push(block);
      }
    }
    if (run.length) runs.push({ type: 'cards', items: run });

    for (const item of runs) {
      if (item.type === 'shelf') {
        lower.createDiv({ cls: 'js-section-label', text: String(item.block.title || '').trim() || '书架' });
        const findRow = lower.createDiv({ cls: 'js-portals js-find-portals' });
        this.fillFolderPortals(findRow);
        continue;
      }
      const grid = lower.createDiv({ cls: 'js-grid' });
      const single = item.items.length === 1;
      const hasGoals = item.items.some(b => b.id === 'goals');
      const hasRecent = item.items.some(b => b.id === 'recent');
      for (const block of item.items) {
        const meta = ATRIUM_BLOCKS.find(b => b.id === block.id) || { title: block.id, icon: 'file-text' };
        const title = String(block.title || '').trim() || meta.title;
        if (block.id === 'goals') {
          const goalCard = this.createCard(grid, title, 'target', single || !hasRecent ? 'span-12' : 'span-8');
          await this.renderTodayTargetEditor(goalCard);
          if (stamp !== (this._dashStamp || 0) || !lower.isConnected) return;
        } else if (block.id === 'recent') {
          const recentCard = this.createCard(grid, title, 'history', single || !hasGoals ? 'span-12' : 'span-4');
          recentCard.addClass('js-recent-card');
          this.fillRecentCard(recentCard);
        } else if (block.id === 'attachments') {
          const attachCard = this.createCard(grid, title, 'paperclip', 'span-12');
          this.fillAttachmentCard(attachCard);
        }
      }
    }
  }

  fillAttachmentCard(attachCard) {
    attachCard.createDiv({
      cls: 'js-row-meta',
      text: '这里管理笔记用到的图片、PDF 等附件：新插入的附件会自动命名并归到所属笔记的文件夹。点「立即扫描」查看占了哪些空间，按类型分段显示占用比例，点某一段可以列出该类文件并在系统中定位。这里还负责检查引用、修补历史遗留和清理没用的文件。'
    });
    const usageHost = attachCard.createDiv({ cls: 'js-attach-usage' });
    this.renderAttachmentUsage(usageHost);
    const inline = attachCard.createDiv({ cls: 'js-inline-actions' });
    this.createAction(inline, '立即扫描', 'scan-search', async () => {
      this._suspendDashRefresh = true;
      try {
        const h = await this.scanAttachmentHealth();
        this._attachUsage = this.summarizeAttachmentUsage(h.attachments);
        await this.writeAttachmentReport(false, { open: false });
        // 只刷新可视化块，不整页重画，避免打断滚动位置。
        for (const wrap of this.liveDashboards()) {
          for (const el of wrap.querySelectorAll('.js-attach-usage')) this.renderAttachmentUsage(el);
        }
        // 与「检查清理」弹窗保持同一套口径：空白 = 0 字节文件 + 空文件夹，
        // 不再把「空文件夹」单列，避免两处数字对不上。
        new Notice(`附件 ${h.attachments.length}｜孤儿 ${h.orphans.length}｜空白 ${h.empties.length + h.emptyFolders.length}｜失效引用 ${h.broken.length}`);
      } finally {
        this.endDashSuspend(400);
      }
    }, 'small');
    this.createAction(inline, '检查清理', 'trash-2', async () => {
      this._suspendDashRefresh = true;
      try {
        const result = await this.writeAttachmentReport(false, { open: false });
        new AtriumAttachmentReportModal(this.app, this, result, { title: '检查清理', mode: 'clean' }).open();
      } finally {
        this.endDashSuspend(400);
      }
    }, 'small');
    this.createAction(inline, '回收站', 'archive', async () => {
      await this.openAttachmentTrash();
    }, 'small');
    this.createAction(inline, '归位整理', 'folder-symlink', () => this.openAttachmentRehouse(), 'small is-end');
  }

  // 清掉「层」相关的 DOM 状态，让这个容器回到「首页」语义。
  clearLayerState(host) {
    if (!host) return;
    delete host.dataset.layerKind;
    delete host.dataset.layerPath;
    delete host.dataset.layerStatus;
    host.dataset.jsLayerHome = '1';
  }

  renderLayer(host, state) {
    // 记住这一层是什么，刷新时按同一目标重新取数据即可，不必整层重画。
    host.dataset.layerKind = state.kind || 'folder';
    host.dataset.layerPath = state.path || '';
    host.dataset.layerStatus = state.status || '';
    delete host.dataset.jsLayerHome;
    const bar = host.createDiv({ cls: 'js-layer-bar' });
    const goBack = () => {
      if (!state || state.kind === 'status') { this.showLayer(null); return; }
      const folderPath = state.path || '';
      if (!folderPath.includes('/')) { this.showLayer(null); return; }
      this.showLayer({ kind: 'folder', path: folderPath.split('/').slice(0, -1).join('/') });
    };
    this.createAction(bar, '返回', 'arrow-left', goBack, 'small is-glass');

    const crumbs = bar.createDiv({ cls: 'js-layer-crumbs' });
    const addCrumb = (label, next, current) => {
      if (crumbs.childNodes.length) crumbs.createSpan({ cls: 'js-layer-sep', text: '/' });
      if (current) {
        crumbs.createSpan({ cls: 'js-layer-crumb is-current', text: label });
        return;
      }
      const btn = crumbs.createEl('button', { cls: 'js-layer-crumb', attr: { type: 'button' }, text: label });
      btn.addEventListener('click', evt => {
        evt.preventDefault();
        evt.stopPropagation();
        this.showLayer(next);
      });
    };
    addCrumb('工作台', null, false);

    if (state.kind === 'status') {
      addCrumb(state.status || '在办', null, true);
      const files = this.filesWithStatus(state.status).sort((a, b) => b.stat.mtime - a.stat.mtime);
      this.renderLayerNotes(host, files, '还没有这种状态的笔记。');
      return;
    }

    const folderPath = state.path || '';
    const parts = folderPath.split('/').filter(Boolean);
    parts.forEach((name, index) => {
      const path = parts.slice(0, index + 1).join('/');
      const current = index === parts.length - 1;
      addCrumb(name, current ? null : { kind: 'folder', path }, current);
    });
    const actions = bar.createDiv({ cls: 'js-layer-actions' });
    this.createAction(actions, '新建一类', 'folder-plus', () => this.createCategory(folderPath), 'small');
    this.createAction(actions, '在这里新建', 'file-plus', () => this.createHere(folderPath), 'small primary');

    const subs = this.childFolders(folderPath);
    if (subs.length) {
      const subsHost = host.createDiv({ cls: 'js-layer-subs' });
      subsHost.createDiv({ cls: 'js-section-label', text: '这一层' });
      const row = subsHost.createDiv({ cls: 'js-portals js-find-portals js-subfolder-portals' });
      this.fillLayerSubfolders(row, folderPath);
    }
    this.renderLayerNotes(host, this.directNotes(folderPath), subs.length ? '这一层没有直接放着的笔记。' : '这里还是空的。可以点「在这里新建」，或点「新建一类」。');
  }

  // 新建文件夹后只重建「这一层」区块，不进入新文件夹、不重画笔记列表。
  refreshLayerSubfolders() {
    for (const wrap of this.liveDashboards()) {
      for (const host of wrap.querySelectorAll('.js-layer')) {
        if (!host.isConnected) continue;
        if ((host.dataset.layerKind || '') === 'status') continue;
        this.syncLayerSubfolders(host, host.dataset.layerPath || '');
      }
    }
    this.rerenderOpenMaps();
  }

  // 把某一层的「这一层」子文件夹区块与真实数据对齐。
  // 注意：这一层原本没有子文件夹时容器不存在，必须在这里补建，
  // 否则新建的第一个分类永远显示不出来（只填已存在的容器是不够的）。
  syncLayerSubfolders(host, path) {
    const subs = this.childFolders(path);
    let subsHost = null;
    for (const child of Array.from(host.children || [])) {
      if (child && typeof child.hasClass === 'function' && child.hasClass('js-layer-subs')) { subsHost = child; break; }
    }
    if (!subs.length) { if (subsHost) subsHost.remove(); return; }
    if (!subsHost) {
      subsHost = document.createElement('div');
      subsHost.className = 'js-layer-subs';
      const listHost = Array.from(host.children || []).find(c => c && typeof c.hasClass === 'function' && c.hasClass('js-layer-notes'));
      if (listHost && listHost.parent) host.insertBefore(subsHost, listHost);
      else host.appendChild(subsHost);
    }
    subsHost.empty();
    subsHost.createDiv({ cls: 'js-section-label', text: '这一层' });
    const row = subsHost.createDiv({ cls: 'js-portals js-find-portals js-subfolder-portals' });
    this.fillLayerSubfolders(row, path);
  }

  fillLayerSubfolders(row, folderPath) {
    row.empty();
    for (const sub of this.childFolders(folderPath)) {
      const count = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(`${sub.path}/`)).length;
      const card = row.createDiv({ cls: 'js-portal', attr: { role: 'button', tabindex: '0' } });
      const icon = card.createDiv({ cls: 'js-portal-icon' });
      setIcon(icon, 'folder');
      card.createDiv({ cls: 'js-portal-title', text: sub.name });
      const stats = card.createDiv({ cls: 'js-portal-stats' });
      stats.createSpan({ text: `${count} 篇`, cls: 'is-total' });
      const open = evt => {
        evt.preventDefault();
        evt.stopPropagation();
        this.showLayer({ kind: 'folder', path: sub.path });
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') open(evt); });
    }
  }

  renderLayerNotes(host, files, emptyText) {
    // 列表挂在一个稳定的容器里，刷新时只替换这个容器，顶栏、面包屑、滚动都不动。
    let listHost = null;
    for (const child of Array.from(host.children || [])) {
      if (child && typeof child.hasClass === 'function' && child.hasClass('js-layer-notes')) { listHost = child; break; }
    }
    if (!listHost) listHost = host.createDiv({ cls: 'js-layer-notes' });
    listHost.empty();
    const grid = listHost.createDiv({ cls: 'js-grid' });
    const card = this.createCard(grid, '笔记', 'file-text', 'span-12');
    if (!files.length) {
      card.createDiv({ cls: 'js-empty', text: emptyText });
      return;
    }
    files.forEach(f => {
      const row = card.createDiv({ cls: 'js-list-row clickable', attr: { role: 'button', tabindex: '0', 'data-note-path': f.path } });
      const main = row.createDiv({ cls: 'js-list-main' });
      main.createDiv({ cls: 'js-row-title', text: f.basename });
      const bits = [];
      const status = this.fm(f)['状态'];
      if (status) bits.push(String(status));
      if (f.parent) bits.push(f.parent.path);
      main.createDiv({ cls: 'js-row-meta', text: bits.filter(Boolean).join(' · ') });
      const created = this.noteCreatedLabel(f);
      if (created) row.createDiv({ cls: 'js-row-date', text: created });
      const open = () => this.openPath(f.path);
      row.addEventListener('click', open);
      row.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); open(); } });
      row.addEventListener('contextmenu', evt => {
        evt.preventDefault();
        evt.stopPropagation();
        this.showNoteMenu(evt, f);
      });
    });
  }

  noteCreatedLabel(file) {
    const raw = this.fm(file)['创建日期'];
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return this.ymd(d);
      const text = String(raw).trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    }
    if (file.stat && file.stat.ctime) return this.ymd(new Date(file.stat.ctime));
    return '';
  }

  showNoteMenu(evt, file) {
    const menu = new Menu();
    menu.addItem(item => item.setTitle('分屏打开').setIcon('panel-right').onClick(() => this.openPathSplit(file.path)));
    menu.addItem(item => item.setTitle('打开所在位置').setIcon('folder-open').onClick(() => this.showInFileExplorer(file)));
    menu.addItem(item => item.setTitle('导出').setIcon('download').onClick(() => this.exportNoteZip(file)));
    menu.addItem(item => item.setTitle('删除').setIcon('trash-2').onClick(() => this.confirmTrashNote(file)));
    menu.showAtMouseEvent(evt);
  }

  async showInFileExplorer(file) {
    if (!file || !file.path) return;
    try {
      // 直接复用 Obsidian 原生「在系统资源管理器中显示」的实现：
      // app.showInFolder → electron.remote.shell.showItemInFolder（主进程调用，具备前台权限）。
      // 不要自己 require('electron').shell —— 渲染进程调用会被 Windows 前台锁拦下，窗口压在 Obsidian 之下。
      this.app.showInFolder(file.path);
    } catch (e) {
      console.error('Atrium reveal in explorer failed', e);
      new Notice('无法打开所在文件夹');
    }
  }

  async confirmTrashNote(file) {
    const confirm = new AtriumConfirmModal(this.app, '删除这篇笔记？', `“${file.basename}”会移入回收站。`, '删除');
    confirm.open();
    if (!(await confirm.promise)) return;
    const ok = await this.trashFile(file);
    if (!ok) { new Notice('删除失败，笔记仍在原处'); return; }
    // 删除是用户已确认的动作，结果必须立刻可见：
    // 1) 先把这一行从当前层里摘掉（不依赖任何防抖/挂起标志，任何情况下都不会残留）；
    // 2) 再按当前层重取一次数据，把计数、空态、子文件夹一起对齐。
    this.dropNoteRow(file.path);
    this.refreshAfterFileChange();
  }

  dropNoteRow(path) {
    const key = normalizePath(path || '');
    if (!key) return;
    for (const wrap of this.liveDashboards()) {
      for (const row of wrap.querySelectorAll('.js-layer-notes .js-list-row[data-note-path]')) {
        if ((row.getAttribute('data-note-path') || '') === key && row.parentNode) row.parentNode.removeChild(row);
      }
    }
  }

  refreshAfterFileChange() {
    this.cancelPendingDashRefresh();
    try {
      this.refreshDashboardBits('structure');
    } catch (e) {
      console.error('Atrium refresh after file change failed', e);
    }
  }

  isProtectedScanPath(path) {
    const p = normalizePath(path || '');
    return p === '.obsidian' || p.startsWith('.obsidian/') || p === '.trash' || p.startsWith('.trash/');
  }

  isProtectedEmptyFolder(path) {
    const p = normalizePath(path || '');
    if (!p || p === '/' || this.isProtectedScanPath(p)) return true;
    const attach = this.settings.attachmentRoot || PATHS.attachments;
    // 领域根目录按库根实际文件夹动态认定，新建领域立刻受保护，不会被当成空文件夹清理。
    const domainRoots = (this.app.vault.getRoot().children || [])
      .filter(c => c instanceof TFolder && !this.systemNames().has(c.name) && !c.name.startsWith('.'))
      .map(c => `${attach}/${c.name}`);
    const roots = [
      attach,
      `${attach}/${PATHS.studio}`,
      this.backgroundFolder(),
      `${attach}/${PATHS.sharedAttachments}`,
      ...domainRoots,
      this.settings.templatesFolder || PATHS.templates,
      this.settings.inboxFolder,
      this.settings.dailyFolder,
      PATHS.studio,
      PATHS.sharedAttachments
    ].filter(Boolean).map(normalizePath);
    return roots.includes(p);
  }

  trashCleanRelPath(filePath) {
    const root = normalizePath(this.settings.attachmentRoot || PATHS.attachments);
    const p = normalizePath(filePath);
    if (p === root) return root.replace(/[\\/]/g, '_');
    if (p.startsWith(`${root}/`)) return p.slice(root.length + 1);
    return p;
  }

  async openAttachmentTrash() {
    const rel = '.trash';
    // 移动端没有 Node / Electron：require 未定义，getBasePath 也不存在。
    // 先挡掉，避免抛错被 catch 吞成一句误导的「无法打开系统资源管理器」。
    if (!Platform.isDesktopApp) {
      new Notice('移动端请在文件列表里直接打开 .trash 文件夹');
      return;
    }
    try {
      await this.adapterEnsure(rel);
      const adapter = this.app.vault.adapter;
      const base = typeof adapter.getBasePath === 'function'
        ? adapter.getBasePath()
        : (adapter.basePath || '');
      if (!base) { new Notice('无法定位库路径'); return; }
      const full = `${String(base).replace(/[\\/]+$/, '')}/${rel}`;
      // showItemInFolder 的语义是「在父目录里选中它」，对文件夹只会打开上一层，
      // 所以要进 .trash 本身必须用 openPath；优先走 remote（主进程），窗口才会到最前。
      const el = typeof window !== 'undefined' && typeof window.require === 'function'
        ? window.require('electron')
        : null;
      const shell = el && ((el.remote && el.remote.shell) || el.shell);
      if (!shell || typeof shell.openPath !== 'function') {
        new Notice('当前环境不支持打开系统资源管理器');
        return;
      }
      const err = await shell.openPath(full);
      if (err) new Notice('无法打开系统资源管理器');
    } catch (e) {
      console.error('Atrium open trash failed', e);
      new Notice('无法打开系统资源管理器');
    }
  }

  collectEmptyFolders() {
    const out = [];
    const walk = (folder) => {
      if (!(folder instanceof TFolder)) return;
      const p = normalizePath(folder.path || '');
      if (p && this.isProtectedScanPath(p)) return;
      const children = folder.children || [];
      if (p && !children.length && !this.isProtectedEmptyFolder(p)) out.push(folder);
      children.forEach(child => { if (child instanceof TFolder) walk(child); });
    };
    walk(this.app.vault.getRoot());
    return out.sort((a, b) => b.path.split('/').length - a.path.split('/').length);
  }

  isBlankOnlySubtree(folderPath) {
    const p = normalizePath(folderPath || '');
    if (!p || this.isProtectedEmptyFolder(p) || this.isProtectedScanPath(p)) return false;
    const folder = this.app.vault.getAbstractFileByPath(p);
    if (!(folder instanceof TFolder)) return false;
    const prefix = `${p}/`;
    return !this.app.vault.getFiles().some(f => f.path.startsWith(prefix) && (f.stat?.size ?? 0) > 0);
  }

  buildBlankGroups(empties, emptyFolders) {
    const emptyFiles = (empties || []).map(f => normalizePath(f.path || f));
    const emptyFolderPaths = (emptyFolders || []).map(f => normalizePath(f.path || f));

    const climbBlankRoot = (startPath) => {
      let cur = normalizePath(startPath || '');
      if (!cur) return '';
      if (!this.isBlankOnlySubtree(cur)) return '';
      let best = cur;
      let parent = cur.includes('/') ? cur.split('/').slice(0, -1).join('/') : '';
      while (parent && this.isBlankOnlySubtree(parent)) {
        best = parent;
        parent = parent.includes('/') ? parent.split('/').slice(0, -1).join('/') : '';
      }
      return best;
    };

    const groups = new Map();
    const ensure = (path, kind) => {
      if (!groups.has(path)) groups.set(path, { path, kind, files: [], folders: [], fileCount: 0, folderCount: 0 });
      return groups.get(path);
    };

    for (const fp of emptyFolderPaths) {
      const root = climbBlankRoot(fp) || fp;
      const g = ensure(root, 'folder');
      g.folders.push(fp);
      if (fp !== root) g.folderCount += 1;
    }

    for (const ep of emptyFiles) {
      const parent = ep.includes('/') ? ep.split('/').slice(0, -1).join('/') : '';
      const root = parent ? climbBlankRoot(parent) : '';
      if (root) {
        const g = ensure(root, 'folder');
        g.files.push(ep);
        g.fileCount += 1;
      } else {
        const g = ensure(ep, 'file');
        g.files.push(ep);
        g.fileCount += 1;
      }
    }

    return [...groups.values()].sort((a, b) => a.path.localeCompare(b.path, 'zh'));
  }

  blankGroupLabel(group) {
    const bits = [];
    if (group.fileCount) bits.push(`${group.fileCount} 个空白文件`);
    if (group.folderCount) bits.push(`${group.folderCount} 个空文件夹`);
    if (!bits.length) return group.path;
    return `${group.path}（含 ${bits.join(' · ')}）`;
  }

  async scanAttachmentHealth() {
    const allFiles = this.app.vault.getFiles();
    const attachments = allFiles.filter(file => this.isRehouseAttachment(file));
    const index = await this.buildAttachmentReferenceIndex();
    const canTrashAttachment = file => index.ready && !index.refs.has(file.path) && !this.rehouseProtection(file, index);
    const orphans = attachments.filter(canTrashAttachment);
    const broken = [];
    const unresolved = this.app.metadataCache.unresolvedLinks || {};
    for (const [src, targets] of Object.entries(unresolved)) {
      for (const target of Object.keys(targets || {})) {
        if (/\.(png|jpe?g|gif|webp|svg|pdf|webm|mp4|mp3|wav|m4a|mov|avi|docx?|xlsx?|pptx?)$/i.test(target) && !target.startsWith('file:///') && target !== 'xxx.jpg') {
          broken.push({ source: src, target });
        }
      }
    }
    const empties = allFiles.filter(f => !this.isProtectedScanPath(f.path) && f.stat?.size === 0 &&
      (!this.isRehouseAttachment(f) || canTrashAttachment(f)));
    const emptyFolders = this.collectEmptyFolders();
    return { attachments, orphans, broken, empties, emptyFolders };
  }

  // 把附件按扩展名聚合成占用分布，供工作台的分布条使用。纯内存聚合，无 IO。
  summarizeAttachmentUsage(attachments) {
    const list = Array.isArray(attachments) ? attachments : [];
    const sizeOf = f => (f && f.stat && f.stat.size) || 0;
    const total = list.reduce((s, f) => s + sizeOf(f), 0);
    const map = new Map();
    for (const f of list) {
      const ext = ((f.extension || '').toLowerCase() || '(无扩展名)');
      if (!map.has(ext)) map.set(ext, { ext, count: 0, size: 0, files: [] });
      const g = map.get(ext);
      g.count += 1;
      g.size += sizeOf(f);
      g.files.push({ path: f.path, name: f.name || f.basename || '', size: sizeOf(f) });
    }
    const groups = [...map.values()]
      .map(g => ({ ...g, files: g.files.sort((a, b) => b.size - a.size) }))
      .sort((a, b) => b.size - a.size);
    const vaultBytes = this.app.vault.getFiles().reduce((s, f) => s + sizeOf(f), 0);
    return { total, vaultBytes, groups };
  }

  formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
    if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${n} B`;
  }

  usageColor(index) {
    return `hsl(${(index * 47 + 200) % 360} 62% 55%)`;
  }

  // 渲染工作台附件占用分布：单条横向分段 + 圆点图例。没有缓存时只给一行提示。
  renderAttachmentUsage(host) {
    if (!host) return;
    host.empty();
    const usage = this._attachUsage;
    if (!usage || !usage.groups || !usage.groups.length) {
      host.createDiv({ cls: 'js-row-meta', text: '点「立即扫描」查看附件占用分布。' });
      return;
    }
    const total = usage.total || 0;
    const main = usage.groups.slice(0, 8);
    const rest = usage.groups.slice(8);
    const segs = main.map((g, i) => ({ ext: g.ext, count: g.count, size: g.size, files: g.files, color: this.usageColor(i) }));
    if (rest.length) {
      segs.push({
        ext: '其他',
        count: rest.reduce((s, g) => s + g.count, 0),
        size: rest.reduce((s, g) => s + g.size, 0),
        files: rest.flatMap(g => g.files),
        color: 'var(--js-muted)'
      });
    }
    const bar = host.createDiv({ cls: 'js-usage-bar' });
    for (const seg of segs) {
      const pct = total > 0 ? (seg.size / total) * 100 : 0;
      const el = bar.createDiv({ cls: 'js-usage-seg' });
      el.style.setProperty('flex', `0 0 ${pct}%`);
      el.style.setProperty('background', seg.color);
      el.setAttribute('aria-label', `${seg.ext}：${seg.count} 个，${this.formatBytes(seg.size)}`);
      el.addEventListener('click', evt => {
        evt.preventDefault(); evt.stopPropagation();
        new AtriumAttachmentUsageModal(this.app, this, seg, total).open();
      });
    }
    const ratio = usage.vaultBytes > 0 ? (total / usage.vaultBytes) * 100 : 0;
    const totalCount = usage.groups.reduce((s, g) => s + g.count, 0);
    host.createDiv({
      cls: 'js-usage-head',
      text: `附件 ${this.formatBytes(total)}｜共 ${totalCount} 个文件｜占全库 ${ratio.toFixed(1)}%`
    });
    const legend = host.createDiv({ cls: 'js-usage-legend' });
    for (const seg of segs) {
      const item = legend.createDiv({ cls: 'js-usage-item' });
      const dot = item.createDiv({ cls: 'js-usage-dot' });
      dot.style.setProperty('background', seg.color);
      item.createSpan({ text: `${seg.ext} ${seg.count} 个 · ${this.formatBytes(seg.size)}` });
      item.addEventListener('click', evt => {
        evt.preventDefault(); evt.stopPropagation();
        new AtriumAttachmentUsageModal(this.app, this, seg, total).open();
      });
    }
  }

  async adapterEnsure(path) {
    const a = this.app.vault.adapter;
    const parts = normalizePath(path).split('/');
    let cur = '';
    for (const p of parts) {
      cur = cur ? `${cur}/${p}` : p;
      if (!(await a.exists(cur))) await a.mkdir(cur);
    }
  }

  async writeAttachmentReport(clean, opts = {}) {
    if (clean && (this._rehouseRunning || this._attachmentAutoTrash || this._attachmentCleaning)) {
      new Notice('已有附件操作正在执行');
      return null;
    }
    if (clean) this._attachmentCleaning = true;
    try {
      return await this.buildAttachmentReport(clean, opts);
    } finally {
      if (clean) this._attachmentCleaning = false;
    }
  }

  async buildAttachmentReport(clean, opts) {
    let h = await this.scanAttachmentHealth();
    const moved = [];
    const failed = [];
    const folder = `.trash/${clean ? '附件清理' : '附件扫描'}-${this.ymd().replace(/-/g, '')}`;
    const orphanPaths = new Set((h.orphans || []).map(f => normalizePath(f.path)));
    const emptyPaths = new Set((h.empties || []).map(f => normalizePath(f.path)));
    let blankGroups = this.buildBlankGroups(h.empties, h.emptyFolders);
    const blankRootPaths = new Set(blankGroups.map(g => g.path));
    const blankFolderRoots = new Set(blankGroups.filter(g => g.kind === 'folder').map(g => g.path));
    const cleanPaths = [...new Set([...orphanPaths, ...blankRootPaths])]
      .sort((a, b) => b.split('/').length - a.split('/').length);
    if (clean && cleanPaths.length) {
      await this.adapterEnsure(folder);
      for (const srcPath of cleanPaths) {
        const abs = this.app.vault.getAbstractFileByPath(srcPath);
        const isFolderTarget = blankFolderRoots.has(srcPath);
        if (isFolderTarget) {
          if (!(abs instanceof TFolder)) {
            failed.push({ path: srcPath, reason: '文件夹已不存在' });
            continue;
          }
          if (this.isProtectedEmptyFolder(srcPath)) {
            failed.push({ path: srcPath, reason: '受保护目录，已跳过' });
            continue;
          }
          if (!this.isBlankOnlySubtree(srcPath)) {
            failed.push({ path: srcPath, reason: '目录下已有非空文件' });
            continue;
          }
        } else {
          if (!(abs instanceof TFile)) {
            failed.push({ path: srcPath, reason: '文件已不存在' });
            continue;
          }
          const stillOrphan = orphanPaths.has(srcPath);
          const wasEmpty = emptyPaths.has(srcPath) || blankRootPaths.has(srcPath);
          if (wasEmpty && !stillOrphan && (abs.stat?.size ?? 0) !== 0) {
            failed.push({ path: srcPath, reason: '已不再是空白文件' });
            continue;
          }
        }
        const rel = this.trashCleanRelPath(srcPath);
        const dst = normalizePath(`${folder}/${rel}`);
        const parent = dst.split('/').slice(0, -1).join('/');
        if (parent) await this.adapterEnsure(parent);
        try {
          await this.app.vault.adapter.rename(srcPath, dst);
          moved.push([srcPath, dst]);
        } catch (e) {
          console.error('Atrium clean failed', srcPath, e);
          failed.push({ path: srcPath, reason: (e && e.message) ? e.message : '移动失败' });
        }
      }
      h = await this.scanAttachmentHealth();
      blankGroups = this.buildBlankGroups(h.empties, h.emptyFolders);
    }
    const scannedAt = new Date().toLocaleString();
    const lines = ['# 附件清理报告', '', `扫描时间：${scannedAt}`, '', `- 附件根目录：${this.settings.attachmentRoot}`, `- 扫描附件：${h.attachments.length}`, `- 当前孤儿附件：${h.orphans.length}`, `- 当前空白文件：${h.empties.length}`, `- 当前空文件夹：${h.emptyFolders.length}`, `- 空白归并项：${blankGroups.length}`, `- 当前失效引用：${h.broken.length}`, `- 本次移入 Trash：${moved.length}`, `- 本次失败：${failed.length}`, '', '## 当前规则', '', `- 新附件在插入时直接写入 \`${this.settings.attachmentRoot}/顶层文件夹/笔记名/\` 并以时间戳-标签命名；「归位整理」用于修补历史遗留。`, '- 共享附件、Canvas、背景和归属不明的附件不会自动归位。', '- 删除笔记后，仅在能确认附件归属、且无其他引用或保护用途时才回收。', '- 空白文件（0 字节）与空文件夹可在手动检查清理时一并移入回收站；不会自动清理。', '- 空白列表按最上层空白目录归并显示。', '', '## 当前孤儿附件', ''];
    if (h.orphans.length) h.orphans.forEach(f => lines.push(`- \`${f.path}\``)); else lines.push('- 无');
    lines.push('', '## 空白', '');
    if (blankGroups.length) blankGroups.forEach(g => lines.push(`- \`${this.blankGroupLabel(g)}\``)); else lines.push('- 无');
    lines.push('', '## 失效引用', '');
    if (h.broken.length) h.broken.forEach(x => lines.push(`- \`${x.source}\` → \`${x.target}\``)); else lines.push('- 无');
    lines.push('', '## 本次清理', '');
    if (moved.length) moved.forEach(x => lines.push(`- \`${x[0]}\` → \`${x[1]}\``)); else lines.push(clean ? '- 没有可清理的项目' : '- 未执行清理');
    if (failed.length) {
      lines.push('', '## 本次失败', '');
      failed.forEach(x => lines.push(`- \`${x.path}\`（${x.reason}）`));
    }

    const path = PATHS.cleanReport;
    const reportParent = path.split('/').slice(0, -1).join('/');
    if (reportParent) await this.ensureFolder(reportParent);
    let f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await this.app.vault.modify(f, lines.join('\n')); else f = await this.app.vault.create(path, lines.join('\n'));
    if (opts.notice) new Notice(opts.notice);
    if (opts.open) await this.app.workspace.getLeaf(false).openFile(f);
    return {
      scannedAt,
      attachments: h.attachments.length,
      orphans: h.orphans.map(x => x.path),
      empties: h.empties.map(x => x.path),
      emptyFolders: h.emptyFolders.map(x => x.path),
      blankGroups,
      broken: h.broken.map(x => ({ source: x.source, target: x.target })),
      moved,
      failed,
      cleaned: !!clean
    };
  }


  systemNames() { return systemNames(this); }

  isHiddenFolder(name) {
    if (this.systemNames().has(name)) return true;
    const hidden = Array.isArray(this.settings.hiddenFolders) ? this.settings.hiddenFolders : [];
    return hidden.includes(name);
  }

  contentFiles() {
    return this.app.vault.getMarkdownFiles().filter(f => {
      if (!f || !f.path) return false;
      const root = f.path.split('/')[0];
      if (this.systemNames().has(root)) return false;
      if (f.path.startsWith('.trash/')) return false;
      return true;
    });
  }

  filesWithStatus(status) {
    const want = String(status || '').trim();
    if (!want) return [];
    return this.contentFiles().filter(f => String(this.fm(f)['状态'] ?? '').trim() === want);
  }

  topFolders() {
    const root = this.app.vault.getRoot();
    return (root.children || [])
      .filter(c => c instanceof TFolder && !this.isHiddenFolder(c.name) && !c.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  }

  childFolders(folderPath) {
    const dir = this.app.vault.getAbstractFileByPath(folderPath);
    if (!(dir instanceof TFolder)) return [];
    return dir.children
      .filter(c => c instanceof TFolder)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  }

  directNotes(folderPath) {
    const dir = this.app.vault.getAbstractFileByPath(folderPath);
    if (!(dir instanceof TFolder)) return [];
    return dir.children
      .filter(c => c instanceof TFile && c.extension === 'md')
      .sort((a, b) => a.basename.localeCompare(b.basename, 'zh'));
  }

  listTemplateFiles() {
    const folder = this.app.vault.getAbstractFileByPath(this.settings.templatesFolder);
    if (!(folder instanceof TFolder)) return [];
    return folder.children
      .filter(c => c instanceof TFile && c.extension === 'md')
      .sort((a, b) => a.basename.localeCompare(b.basename, 'zh'));
  }

  isDiaryTemplate(file) {
    const name = String(file && file.basename || '').replace(/\.md$/i, '');
    return name === '日记模板' || name === '日记' || /^日记/.test(name);
  }

  async pickOption(title, options, opts = {}) {
    const modal = new AtriumPickModal(this.app, title, options, opts);
    modal.open();
    return modal.promise;
  }

  async pickNewType(folderOverride = null, opts = {}) {
    const entries = this.noteTypeEntries();
    if (!entries.length) {
      this.showPathSetupPrompt({
        title: '还没有新建类型',
        message: '请先到插件设置里添加新建类型：填写名称、模板文件（可留空）和落点文件夹，首页「新建」就会出现对应卡片。',
        settingPath: '设置 → 第三方插件 → Atrium → 新建类型'
      });
      return;
    }
    const options = entries.map((entry, index) => ({
      id: String(index),
      label: entry.label,
      icon: entry.icon || this.noteTypeIcon(entry.label)
    }));
    const picked = await this.pickOption('新建', options);
    if (picked === null || picked === undefined) return;
    const entry = entries[Number(picked)];
    if (entry) await this.createNewTypeEntry(entry, folderOverride, opts);
  }

  // 用自定义的新建类型创建笔记：模板可留空（空白笔记），落点取类型设置，其次取模板里的「落点」。
  async createNewTypeEntry(entry, folderOverride = null, opts = {}) {
    const label = String(entry && entry.label || '').trim() || '笔记';
    const templatePath = entry && entry.template ? normalizePath(entry.template) : '';
    let raw = '';
    if (templatePath) {
      const file = this.app.vault.getAbstractFileByPath(templatePath);
      if (!(file instanceof TFile)) {
        this.showPathSetupPrompt({
          title: '找不到模板文件',
          message: `新建类型「${label}」的模板文件「${templatePath}」不存在。请到设置里修改模板路径，或者把它留空以新建空白笔记。`,
          settingPath: '设置 → 第三方插件 → Atrium → 新建类型'
        });
        return null;
      }
      raw = await this.app.vault.read(file);
    }
    const tplDest = raw ? frontmatterValue(raw, '落点') : '';
    const typeDest = String(entry && entry.folder || '').trim();
    return this.createNoteAt({
      raw,
      label,
      destSource: typeDest || tplDest,
      folderOverride,
      settingPath: '设置 → 第三方插件 → Atrium → 新建类型',
      opts
    });
  }

  async createNoteAt({ raw = '', label = '笔记', destSource = '', folderOverride = null, settingPath = '设置 → 第三方插件 → Atrium', opts = {} }) {
    const hasOverride = folderOverride !== null && folderOverride !== undefined;
    const source = hasOverride ? folderOverride : destSource;
    const dest = this.folderValue(source);
    if (!this.folderAvailable(dest)) {
      if (hasOverride) {
        this.showPathSetupPrompt({
          title: '目标文件夹不存在',
          message: `目标文件夹「${this.folderDisplay(source)}」在库里不存在，请重新进入那个文件夹后再试。`,
          settingPath
        });
      } else if (!String(destSource || '').trim()) {
        this.showPathSetupPrompt({
          title: '先设置落点文件夹',
          message: `新建类型「${label}」还没有设置落点文件夹。请到设置里填写它要保存到的文件夹路径，保存后再试。`,
          settingPath
        });
      } else {
        this.showPathSetupPrompt({
          title: '落点文件夹不存在',
          message: `新建类型「${label}」的落点文件夹「${this.folderDisplay(destSource)}」在库里不存在。请到设置里改成库里已有的文件夹路径，保存后再试。`,
          settingPath
        });
      }
      return null;
    }
    const title = await this.askTitle(label, '');
    if (!title) return null;
    const clean = this.cleanName(title);
    let body;
    if (raw) {
      body = raw.replace(/\{\{date:YYYY-MM-DD\}\}/g, this.ymd());
      body = this.injectDefaultStatus(body, label);
      if (!body.includes(`# ${clean}`)) {
        if (body.startsWith('---')) body = body.replace(/^(---[\s\S]*?---\s*)/, `$1\n# ${clean}\n\n`);
        else body = `# ${clean}\n\n${body}`;
      }
    } else {
      body = `---\n创建日期: ${this.ymd()}\n---\n\n# ${clean}\n\n`;
    }
    const path = this.joinFolder(dest, `${clean}.md`);
    return this.createUnique(normalizePath(path), body, opts);
  }

  async pickTemplateAndCreate(files, folderOverride = null, opts = {}) {
    const source = (files || this.listTemplateFiles()).filter(f => !this.isDiaryTemplate(f));
    if (!source.length) {
      await this.pickNewType(folderOverride, opts);
      return;
    }
    const options = source.map(f => {
      const label = f.basename.replace(/模板$/, '');
      return { id: f.path, label, icon: this.noteTypeIcon(label) };
    });
    const picked = await this.pickOption('新建', options);
    if (!picked) return;
    const file = this.app.vault.getAbstractFileByPath(picked);
    if (file instanceof TFile) await this.createFromTemplateFile(file, folderOverride, opts);
  }

  async createFromTemplateFile(file, folderOverride = null, opts = {}) {
    const raw = await this.app.vault.read(file);
    const label = String(file.basename || '').replace(/模板$/, '') || '笔记';
    const tplDest = frontmatterValue(raw, '落点');
    return this.createNoteAt({
      raw,
      label,
      destSource: tplDest,
      folderOverride,
      settingPath: '设置 → 第三方插件 → Atrium → 新建类型',
      opts
    });
  }

  // 模板本身不带状态时，沿用「在办」入口里配置的第一个状态，保持模板干净。
  injectDefaultStatus(body, kind) {
    if (!body.startsWith('---')) return body;
    const fm = body.match(/^(---[\s\S]*?\n---)/);
    if (!fm) return body;
    if (/^状态\s*[:：]/m.test(fm[1])) return body;
    const status = this.defaultNoteStatus();
    if (!status) return body;
    const block = fm[1].replace(/\n---$/, `\n状态: ${this.yamlScalar(status)}\n---`);
    return body.replace(fm[1], block);
  }

  async createBlankNote(folderPath, opts = {}, kind = '笔记') {
    const title = await this.askTitle(kind, '');
    if (!title) return null;
    const clean = this.cleanName(title);
    const body = `---\n创建日期: ${this.ymd()}\n---\n\n# ${clean}\n\n`;
    const path = this.joinFolder(folderPath, `${clean}.md`);
    return this.createUnique(normalizePath(path), body, opts);
  }

  async createHere(folderPath, opts = {}) {
    const folderKey = this.folderValue(folderPath);
    const entries = this.noteTypeEntries().filter(e => this.folderValue(e.folder) === folderKey);
    if (entries.length === 1) return this.createNewTypeEntry(entries[0], folderPath, opts);
    if (entries.length > 1) {
      const options = entries.map((entry, index) => ({
        id: String(index),
        label: entry.label,
        icon: entry.icon || this.noteTypeIcon(entry.label)
      }));
      const picked = await this.pickOption('新建', options);
      if (picked === null || picked === undefined) return null;
      const entry = entries[Number(picked)];
      return entry ? this.createNewTypeEntry(entry, folderPath, opts) : null;
    }
    const matched = [];
    for (const file of this.listTemplateFiles()) {
      const raw = await this.app.vault.read(file);
      if (this.folderValue(frontmatterValue(raw, '落点')) === folderKey) matched.push(file);
    }
    if (matched.length === 1) return this.createFromTemplateFile(matched[0], folderPath, opts);
    if (matched.length > 1) return this.pickTemplateAndCreate(matched, folderPath, opts);
    return this.createBlankNote(folderPath, opts);
  }

  async createCategory(folderPath) {
    const name = await this.askTitle('一类', '');
    if (!name) return null;
    const path = normalizePath(`${folderPath}/${this.cleanName(name)}`);
    await this.ensureFolder(path);
    // 只把新文件夹的卡片放进「这一层」，不自动进去。要看再自己点。
    this.refreshLayerSubfolders();
    this.rerenderOpenMaps();
    return path;
  }

  async openMap(state) {
    const existing = this.app.workspace.getLeavesOfType('atrium-map')[0];
    let leaf = existing;
    if (!leaf) {
      leaf = this.app.workspace.getLeaf(false);
      const viewState = leaf.getViewState ? leaf.getViewState() : {};
      if (viewState && viewState.pinned) leaf = this.app.workspace.getLeaf('tab');
    }
    await leaf.setViewState({ type: 'atrium-map', active: true, state });
    this.app.workspace.revealLeaf(leaf);
  }

  fillStatusPortals(parent) {
    parent.empty();
    const entrances = Array.isArray(this.settings.entrances) ? this.settings.entrances : [];
    for (const ent of entrances) {
      if (!ent) continue;
      const status = String(ent.status || '').trim();
      if (!status) continue;
      const label = String(ent.label || '').trim() || status;
      const count = this.filesWithStatus(status).length;
      const card = parent.createDiv({ cls: 'js-portal js-status-card', attr: { role: 'button', tabindex: '0' } });
      card.dataset.status = status;
      const icon = card.createDiv({ cls: 'js-portal-icon' });
      setIcon(icon, String(ent.icon || '').trim() || STATUS_ICONS[status] || 'inbox');
      card.createDiv({ cls: 'js-portal-title', text: label });
      const stats = card.createDiv({ cls: 'js-portal-stats' });
      stats.createSpan({ text: String(count), cls: 'is-total js-status-count' });
      const open = evt => {
        evt.preventDefault();
        evt.stopPropagation();
        this.showLayer({ kind: 'status', status });
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') open(evt); });
    }
  }

  folderPortalSig() {
    return this.topFolders().map(folder => {
      const count = this.app.vault.getMarkdownFiles().filter(f => f.path === folder.path || f.path.startsWith(`${folder.path}/`)).length;
      return `${folder.path}:${count}:${this.areaHomeFor(folder.path) ? 1 : 0}`;
    }).join('|');
  }

  // 某个顶层文件夹如果挂了「区域首页」，点它应该直接开首页，而不是钻进目录层。
  // 例：在区域文件夹里放一篇带 atrium-area 代码块的首页笔记。
  areaHomeFor(folderPath) {
    for (const raw of Object.values(this.settings.areaNotes || {})) {
      const path = String(raw || '');
      if (!path) continue;
      if (path.startsWith(`${folderPath}/`) && this.app.vault.getAbstractFileByPath(path) instanceof TFile) {
        return path;
      }
    }
    return '';
  }

  fillFolderPortals(parent) {
    parent.empty();
    const folders = this.topFolders();
    if (!folders.length) {
      parent.createDiv({ cls: 'js-empty', text: '库里还没有可显示的根目录文件夹。在库根新建文件夹后会出现在这里。' });
      parent.dataset.sig = this.folderPortalSig();
      return;
    }
    for (const folder of folders) {
      const count = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(`${folder.path}/`) || f.parent === folder).length;
      const home = this.areaHomeFor(folder.path);
      const card = parent.createDiv({ cls: 'js-portal', attr: { role: 'button', tabindex: '0' } });
      card.dataset.path = folder.path;
      const icon = card.createDiv({ cls: 'js-portal-icon' });
      setIcon(icon, home ? 'layout-dashboard' : 'folder');
      card.createDiv({ cls: 'js-portal-title', text: folder.name });
      const stats = card.createDiv({ cls: 'js-portal-stats' });
      stats.createSpan({ text: `${count} 篇`, cls: 'is-total' });
      const open = evt => {
        evt.preventDefault();
        evt.stopPropagation();
        // 工作台与区域首页都走 openPath 里的单例分支：已开就跳过去，没开才新建。
        if (home) this.openPath(home);
        else this.showLayer({ kind: 'folder', path: folder.path });
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') open(evt); });
    }
    parent.dataset.sig = this.folderPortalSig();
  }

  trackDashboard(wrap) {
    if (!this._dashBoards) this._dashBoards = new Set();
    this._dashBoards.add(wrap);
  }

  // 当前工作台上每一层「应该显示什么」的指纹：笔记路径 + 子文件夹路径 + 首页统计。
  // 轮询只比这个字符串，不做重渲染，开销极小。
  dashboardSignature(wrap) {
    const parts = [];
    for (const host of wrap.querySelectorAll('.js-layer')) {
      const kind = host.dataset.layerKind || '';
      if (!kind) continue;
      if (kind === 'status') {
        parts.push(`s:${host.dataset.layerStatus || ''}=${this.filesWithStatus(host.dataset.layerStatus || '').map(f => f.path).sort().join(',')}`);
      } else {
        const path = host.dataset.layerPath || '';
        parts.push(`f:${path}=${this.directNotes(path).map(f => f.path).sort().join(',')}|${this.childFolders(path).map(f => f.path).sort().join(',')}`);
      }
    }
    // 首页：入口卡片与最近工作也要能被感知到
    if (wrap.querySelector('.js-find-portals')) parts.push(`home:${this.folderPortalSig()}`);
    return parts.join('\n');
  }

  // 自愈刷新：Obsidian 的预览是缓存 DOM，切走再回来不会重跑渲染；
  // 事件又可能被挂起标志吞掉。所以要有一层「内容指纹」兜底。
  //
  // 早先这里是一个 1.2 秒的 setInterval，每轮都要把每一层的笔记与子文件夹
  // 重新取一遍、排序、拼成字符串 —— 空闲时也在烧 CPU，笔记本上尤其明显。
  // 现在改成按事件校验：只在「可能漏事件」的时刻（切标签、布局变化、窗口重新
  // 可见、焦点离开输入框）比对一次指纹，其余时间零开销。
  startDashboardAutoHeal() {
    if (this._autoHealInstalled) return;
    this._autoHealInstalled = true;

    const schedule = (delay = 240) => {
      if (this._verifyDashTimer) window.clearTimeout(this._verifyDashTimer);
      this._verifyDashTimer = window.setTimeout(() => {
        this._verifyDashTimer = null;
        this.verifyDashboards();
      }, delay);
    };
    this.register(() => {
      if (this._verifyDashTimer) window.clearTimeout(this._verifyDashTimer);
      this._verifyDashTimer = null;
    });

    // 切标签、开新叶、分屏时 Obsidian 不会重跑 renderDashboard，只能靠这里补。
    this.registerEvent(this.app.workspace.on('layout-change', () => schedule(200)));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => schedule(240)));
    // 从后台标签页/最小化回来：隐藏期间量不到尺寸，指纹可能停在旧值。
    this.registerDomEvent(document, 'visibilitychange', () => { if (!document.hidden) schedule(400); });
    this.registerDomEvent(window, 'focus', () => schedule(400));
    // 输入框/弹窗期间不重绘，等焦点离开再补一次。
    this.registerDomEvent(document, 'focusout', () => schedule(300));
    // 布局刚就绪时视图还在构建，补一次；之后全靠事件驱动。
    window.setTimeout(() => this.verifyDashboards(), 900);
  }

  // 指纹比对：一致则只做低成本补色，不一致才重绘。
  // 遇到输入框聚焦、弹窗打开、刷新挂起等「此刻不该动 DOM」的情况先跳过，
  // 并延后重试；最多追八拍（约 10 秒），不会退化成常驻轮询。
  verifyDashboards(depth = 0) {
    let retry = false;
    try {
      for (const wrap of this.liveDashboards()) {
        if (!wrap.isConnected) continue;
        if (this._suspendDashRefresh || this._rehouseRunning) { retry = true; continue; }
        const doc = wrap.ownerDocument;
        if (doc && doc.activeElement && wrap.contains(doc.activeElement) &&
            /^(INPUT|TEXTAREA)$/.test(doc.activeElement.tagName)) { retry = true; continue; }
        if (doc && doc.querySelector('.modal-container .modal')) { retry = true; continue; }
        const sig = this.dashboardSignature(wrap);
        if (sig === wrap.dataset.jsSig) {
          // 内容没变但仍可能是「文字色没染上」的状态（重绘时 hero 尚未构建）。
          this.paintHeroToneIfMissing(wrap);
          continue;
        }
        wrap.dataset.jsSig = sig;
        this.repaintDashboard(wrap);
        this.applyHeroTone(wrap);
      }
    } catch (e) {
      console.warn('Atrium auto-heal failed', e);
    }
    if (retry && depth < 8) {
      window.setTimeout(() => this.verifyDashboards(depth + 1), 1200);
    }
  }

  // 判断一个工作台容器此刻对用户是否「可见」：
  // Obsidian 切走的标签页、侧栏、弹出窗口都可能把 DOM 留在 document 里（isConnected 为真）却不可见。
  // 刷新必须只打在可见的那份上，否则会更新到看不见的旧实例，用户眼前永远不动。
  isDashboardVisible(wrap) {
    if (!wrap || !wrap.isConnected) return false;
    try {
      if (!wrap.getClientRects || wrap.getClientRects().length === 0) {
        // 测试环境（jsdom）没有布局，退化为按祖先样式判断
        let node = wrap;
        while (node && node.nodeType === 1) {
          if (node.style && node.style.display === 'none') return false;
          node = node.parentElement;
        }
        return true;
      }
    } catch (_) { return true; }
    return true;
  }

  // 当前所有「可见」的工作台容器。
  // 关键：不能只信登记集合——Obsidian 会缓存并复用旧 DOM，
  // 用户眼前那份可能根本没走过 renderDashboard，要一并收进来。
  liveDashboards() {
    const seen = new Set();
    const all = [];
    const collect = el => {
      if (!el || !el.isConnected || seen.has(el)) return;
      seen.add(el);
      all.push(el);
    };
    for (const wrap of Array.from(this._dashBoards || [])) {
      if (wrap && wrap.isConnected) { collect(wrap); this.trackDashboard(wrap); }
      else if (wrap) this._dashBoards.delete(wrap);
    }
    // 始终补扫一遍文档：缓存复用/弹出窗口/新渲染都可能产生未登记的容器。
    const docs = new Set();
    if (typeof document !== 'undefined') docs.add(document);
    for (const wrap of all) if (wrap.ownerDocument) docs.add(wrap.ownerDocument);
    for (const doc of docs) {
      for (const el of doc.querySelectorAll('.atrium')) {
        if (el && el.isConnected) { collect(el); this.trackDashboard(el); }
      }
    }
    const visible = all.filter(wrap => this.isDashboardVisible(wrap));
    // 全都不可见时（例如短暂隐藏）不要返回空，否则刷新会被整体跳过；
    // 这种情况下仍返回全部，让数据保持一致。
    return visible.length ? visible : all;
  }

  refreshDashboardBits(mode = 'content') {
    for (const wrap of this.liveDashboards()) this.repaintDashboard(wrap);
  }

  // 单块工作台的重绘：层内只换笔记列表与子文件夹卡片，首页只换统计/最近/入口。
  // 「事件刷新」与「事件驱动的自愈校验」共用这一段，避免两套逻辑跑偏。
  repaintDashboard(wrap) {
    if (!wrap || !wrap.isConnected) return;
    for (const host of wrap.querySelectorAll('.js-layer')) {
      if (!host.isConnected) continue;
      const kind = host.dataset.layerKind || '';
      if (!kind) continue;
      const state = kind === 'status'
        ? { kind, status: host.dataset.layerStatus || '' }
        : { kind, path: host.dataset.layerPath || '' };
      const files = kind === 'status'
        ? this.filesWithStatus(state.status).sort((a, b) => b.stat.mtime - a.stat.mtime)
        : this.directNotes(state.path);
      const emptyText = kind === 'status'
        ? '还没有这种状态的笔记。'
        : (this.childFolders(state.path).length ? '这一层没有直接放着的笔记。' : '这里还是空的。可以点「在这里新建」，或点「新建一类」。');
      this.renderLayerNotes(host, files, emptyText);
      if (kind !== 'status') this.syncLayerSubfolders(host, state.path || '');
    }
    for (const card of wrap.querySelectorAll('.js-status-card')) {
      const count = this.filesWithStatus(card.dataset.status).length;
      const node = card.querySelector('.js-status-count');
      if (node) node.textContent = String(count);
    }
    for (const host of wrap.querySelectorAll('.js-find-portals')) {
      if ((host.className || '').includes('js-subfolder-portals')) continue;
      if (host.dataset.sig === this.folderPortalSig()) continue;
      this.fillFolderPortals(host);
    }
    for (const card of wrap.querySelectorAll('.js-recent-card')) this.fillRecentCard(card);
    // 重绘后同步指纹：否则下一次校验会把它当成「内容变了」再重绘一遍，
    // 切标签时就会白重绘一次，层内列表的滚动位置也跟着被重置。
    try { wrap.dataset.jsSig = this.dashboardSignature(wrap); } catch (_) {}
  }

  // 只清空卡片正文，保留 .js-card-head（标题与图标）。
  // 直接 card.empty() 会把标题栏一起删掉。
  clearCardBody(card) {
    if (!card) return;
    for (const child of Array.from(card.children || [])) {
      if (child && typeof child.hasClass === 'function' && child.hasClass('js-card-head')) continue;
      child.remove();
    }
  }

  fillRecentCard(card) {
    this.clearCardBody(card);
    const recent = this.meaningfulFiles().sort((a, b) => b.stat.mtime - a.stat.mtime).slice(0, 5);
    if (!recent.length) { card.createDiv({ cls: 'js-empty', text: '还没有最近工作记录。' }); return; }
    recent.forEach(f => {
      const row = card.createDiv({ cls: 'js-list-row clickable' });
      row.createDiv({ cls: 'js-row-title', text: f.basename });
      row.createDiv({ cls: 'js-row-meta', text: f.parent ? f.parent.path : '' });
      row.addEventListener('click', () => this.openPath(f.path));
    });
  }

  async renderMap(el, state) {
    const wrap = el.createDiv({ cls: 'atrium-area-dashboard' });
    const head = wrap.createDiv({ cls: 'atrium-area-head' });
    const main = head.createDiv({ cls: 'atrium-area-head-main' });
    const icon = main.createDiv({ cls: 'atrium-area-head-icon' });
    setIcon(icon, state.kind === 'status' ? 'list-checks' : 'folder');
    const text = main.createDiv({ cls: 'atrium-area-head-text' });
    if (state.kind === 'status') {
      text.createEl('h1', { text: state.status || '在办' });
      text.createDiv({ cls: 'atrium-area-head-meta', text: '这里列出状态正好是这个词的笔记。模板里写上同样的状态，新笔记会自己出现。' });
      const files = this.filesWithStatus(state.status).sort((a, b) => b.stat.mtime - a.stat.mtime);
      this.renderMapNotes(wrap, files, '还没有这种状态的笔记。');
      return;
    }

    const folderPath = state.path || '';
    const folder = this.app.vault.getAbstractFileByPath(folderPath);
    text.createEl('h1', { text: folderPath.split('/').filter(Boolean).pop() || '地图' });
    text.createDiv({ cls: 'atrium-area-head-meta', text: folderPath });
    const actions = head.createDiv({ cls: 'atrium-area-actions' });
    this.createAction(actions, '新建一类', 'folder-plus', () => this.createCategory(folderPath), 'small');
    this.createAction(actions, '在这里新建', 'file-plus', () => this.createHere(folderPath), 'small primary');
    if (folderPath.includes('/')) {
      const parent = folderPath.split('/').slice(0, -1).join('/');
      this.createAction(actions, '返回上一层', 'corner-up-left', () => this.openMap({ kind: 'folder', path: parent }), 'small');
    } else {
      this.createAction(actions, '回到工作台', 'home', () => this.openPath(this.settings.home), 'small');
    }

    const subs = folder instanceof TFolder ? this.childFolders(folderPath) : [];
    if (subs.length) {
      const grid = wrap.createDiv({ cls: 'atrium-map-folders' });
      for (const sub of subs) {
        const card = grid.createDiv({ cls: 'js-portal', attr: { role: 'button', tabindex: '0' } });
        const ic = card.createDiv({ cls: 'js-portal-icon' });
        setIcon(ic, 'folder');
        card.createDiv({ cls: 'js-portal-title', text: sub.name });
        const n = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(sub.path + '/')).length;
        const stats = card.createDiv({ cls: 'js-portal-stats' });
        stats.createSpan({ text: `${n} 篇`, cls: 'is-total' });
        const open = evt => {
          evt.preventDefault();
          this.openMap({ kind: 'folder', path: sub.path }).catch(() => {});
        };
        card.addEventListener('click', open);
        card.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') open(evt); });
      }
    }
    this.renderMapNotes(wrap, this.directNotes(folderPath), subs.length ? '这一层没有直接放着的笔记。' : '这里还是空的。点「在这里新建」，或点「新建一类」。');
  }

  renderMapNotes(parent, files, emptyText) {
    const section = parent.createDiv({ cls: 'atrium-area-section' });
    section.createEl('h2', { text: '笔记' });
    if (!files.length) {
      section.createDiv({ cls: 'atrium-area-empty', text: emptyText });
      return;
    }
    const list = section.createDiv({ cls: 'atrium-area-list' });
    files.forEach(f => {
      const row = list.createDiv({ cls: 'atrium-area-row', attr: { role: 'button', tabindex: '0' } });
      const body = row.createDiv({ cls: 'atrium-area-row-body' });
      body.createDiv({ cls: 'atrium-area-row-title', text: f.basename });
      const bits = [];
      const status = this.fm(f)['状态'];
      if (status) bits.push(String(status));
      if (f.parent) bits.push(f.parent.path);
      body.createDiv({ cls: 'atrium-area-row-meta', text: bits.filter(Boolean).join(' · ') });
      const open = () => this.openPath(f.path);
      row.addEventListener('click', open);
      row.addEventListener('keydown', evt => { if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); open(); } });
    });
  }

  rerenderOpenMaps() {
    this.app.workspace.getLeavesOfType('atrium-map').forEach(leaf => {
      const view = leaf.view;
      if (view && typeof view.render === 'function') view.render().catch(() => {});
    });
  }

  guideSection(raw, section) {
    const text = String(raw || '');
    const re = new RegExp(`^## ${section}\\s*$`, 'm');
    const match = re.exec(text);
    if (!match) return text || '还没有说明。';
    const rest = text.slice(match.index + match[0].length);
    const next = rest.search(/^## /m);
    const body = (next === -1 ? rest : rest.slice(0, next)).trim();
    return body ? `${body}\n` : '还没有说明。';
  }

  async openGuide(section) {
    this._suspendDashRefresh = true;
    try {
      await this.ensureHowTo();
      const modal = new AtriumGuideModal(this.app, this, section);
      modal.open();
    } finally {
      this.endDashSuspend(400);
    }
  }

  async ensureHowTo() {
    if (this.app.vault.getAbstractFileByPath(HOW_TO)) return;
    await this.ensureFolder(PATHS.studio);
    await this.app.vault.create(HOW_TO, '# 怎么用\n\n## 工作台\n\n先在「设置 → 第三方插件 → Atrium」里填写路径（模板文件夹、日记文件夹等），并在「新建类型」里设置首页「新建」卡片：名称、模板文件（可留空）和落点文件夹。没设置好时插件会弹出提示并带你回到设置页。\n\n## 导出\n\n## 版权与许可\n\n作者：池外 ChiWai。Atrium 采用 PolyForm Noncommercial License 1.0.0 许可：可以免费用于个人用途，也可以自行修改和分享，但禁止出售、收费分发或以任何形式用于商业盈利。许可全文见项目的 LICENSE 文件。\n');
  }

  async editGuide(section) {
    await this.ensureHowTo();
    const file = this.app.vault.getAbstractFileByPath(HOW_TO);
    if (!(file instanceof TFile)) return;
    const text = await this.app.vault.read(file);
    const lines = text.split(/\r?\n/);
    const line = Math.max(0, lines.findIndex(l => l.trim() === `## ${section}`));
    let leaf = this.app.workspace.getLeaf(false);
    const viewState = leaf.getViewState ? leaf.getViewState() : {};
    if (viewState && viewState.pinned) leaf = this.app.workspace.getLeaf('tab');
    await leaf.setViewState({
      type: 'markdown',
      active: true,
      state: { file: file.path, mode: 'source', source: true }
    });
    this.app.workspace.revealLeaf(leaf);
    window.setTimeout(() => {
      const view = leaf.view;
      if (view && view.editor) {
        view.editor.setCursor({ line, ch: 0 });
        view.editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
      }
    }, 40);
  }

  // 解析真正的滚动容器：.markdown-preview-view。
  //
  // 注意：view.previewMode.containerEl 是外层 .markdown-reading-view，不是滚动容器。
  // 早前两个 mount 都直接用了它，于是页面类挂到了 reading-view 上，而 styles.css 里
  // 所有规则都写成 `.markdown-preview-view.is-atrium-page ...` —— 选择器永远不匹配，
  // 那一整段「工作台页面」规则全是死规则。后果是内容层既没变透明、
  // 也没停掉自己那份 ::before 背景和视频壳，同一张背景被画了两遍：
  //   · surface 那层按滚动容器宽度 1392px 铺满（含右侧 12px 滚动条槽）
  //   · 内容层那份按 1380px 铺到滚动条左缘
  // 滚动条槽里露出的就是第二份、裁切位置还不一样的背景，看起来就像「一条背景贴在
  // 滚动条上，并跟着背景动效一起变」。所以必须把类挂到 .markdown-preview-view 上。
  resolvePreviewHost(view) {
    const base = (view.previewMode && view.previewMode.containerEl)
      || (view.containerEl && view.containerEl.querySelector('.markdown-preview-view'));
    if (!base) return null;
    if (base.classList && base.classList.contains('markdown-preview-view')) return base;
    const pv = base.querySelector && base.querySelector('.markdown-preview-view');
    return pv || base;
  }

  // 页面类只允许挂在一个滚动容器上，并清掉旧版残留在父级 .markdown-reading-view 的类。
  markPageHost(host, cls) {
    if (!host || !host.classList) return;
    const all = ['is-atrium-page'];
    for (const c of all) {
      if (c !== cls) host.classList.remove(c);
    }
    host.addClass(cls);
    // 向上清两层：旧版把类挂在 reading-view 上，而 reading-view 是滚动容器的父级。
    let p = host.parentElement;
    for (let i = 0; i < 2 && p && p.classList; i++, p = p.parentElement) {
      p.classList.remove(...all);
    }
  }

  // 同一 leaf 里可能残留上一轮生成的背景层：切预览/源码、重开标签都会重建容器，
  // 旧容器里的 surface 若不清理，同一张背景会被叠画多次（实测能堆到 8 份）。
  pruneStaleSurfaces(keep, root) {
    if (!root || !root.querySelectorAll) return;
    for (const el of root.querySelectorAll('.atrium-hero-surface')) {
      if (el !== keep && el.parentElement) el.parentElement.removeChild(el);
    }
  }

  // 工作台页面的宽度响应：窄窗下切换布局档位与背景高度。
  observeLibraryResize(surface) {
    if (!surface || typeof ResizeObserver === 'undefined') return;
    const host = surface.parentElement || surface;
    if (!this._libraryObservers) this._libraryObservers = new Map();
    const live = this._libraryObservers.get(surface);
    if (live && surface.isConnected) { live.apply(); return; }
    if (live) {
      try { live.ro.disconnect(); } catch (_) {}
      this._libraryObservers.delete(surface);
    }
    for (const [key, prev] of this._libraryObservers) {
      if (key.isConnected) continue;
      try { prev.ro.disconnect(); } catch (_) {}
      this._libraryObservers.delete(key);
    }
    let raf = 0;
    const apply = () => {
      if (!surface.isConnected) return;
      const rect = host.getBoundingClientRect();
      const width = Math.max(0, rect.width || host.clientWidth || 900);
      surface.classList.remove('layout-wide', 'layout-medium', 'layout-narrow', 'layout-compact', 'layout-tiny');
      if (width >= 1120) surface.classList.add('layout-wide');
      else if (width >= 860) surface.classList.add('layout-medium');
      else if (width >= 650) surface.classList.add('layout-narrow');
      else if (width >= 460) surface.classList.add('layout-compact');
      else surface.classList.add('layout-compact', 'layout-tiny');
      this.layoutHomeVideoCrop(surface);
      this.resumeHomeVideo(surface);
    };
    const ro = new ResizeObserver(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    });
    ro.observe(host);
    this._libraryObservers.set(surface, { ro, apply });
    // 插件卸载时统一断开，避免 observer 连同 surface 一起留在内存里。
    this.register(() => { try { ro.disconnect(); } catch (_) {} });
    apply();
  }

  // 冷启动/切换时，.inline-title 会先按主题默认色画一帧，肉眼就是黑字闪一下。
  // 实测结论：笔记正文（含代码块占位）渲染晚于标题，所以 :has(code) / cssclasses
  // 这类「笔记内部」的依据都来不及；唯一赶得上的是在 DOM 插入的微任务里打标记，
  // 那一刻浏览器还没绘制，第一帧就是隐藏状态。
  //
  // 这里同时覆盖两条路径：
  //   1) 启动时已有 / 新建的 markdown 叶子，立即打标记；
  //   2) 之后任何新插入的叶子，由 MutationObserver 在绘制前补上。
  // 标记只加在目标笔记的 .workspace-leaf 上，不影响普通笔记的原生标题。
  installTitleFlashGuard() {
    const pathOf = leaf => {
      const view = leaf && leaf.view;
      if (view && view.file && view.file.path) return view.file.path;
      try {
        const st = leaf.getViewState && leaf.getViewState();
        return st && st.state && st.state.file ? st.state.file : null;
      } catch (_) { return null; }
    };

    // 命中就加类，命中不到就摘掉（叶子换文件时必须撤销，否则会误伤别的笔记）。
    const mark = leaf => {
      if (!leaf || !leaf.containerEl) return false;
      const host = leaf.containerEl.querySelector('.workspace-leaf-content') || leaf.containerEl;
      if (!host) return false;
      const hit = pathOf(leaf) === normalizePath(this.settings.home || '');
      if (hit) {
        if (!host.hasClass('atrium-no-title')) host.addClass('atrium-no-title');
      } else if (host.hasClass('atrium-no-title')) {
        host.removeClass('atrium-no-title');
      }
      return hit;
    };

    this.app.workspace.iterateAllLeaves(mark);

    // 关键：DOM 插入的那一刻 leaf 往往还没写入 file，直接判断会全部落空；
    // 但同一轮任务里很快就会写入。用 queueMicrotask 连追几拍 ——
    // 微任务在浏览器绘制之前全部跑完，所以只要在这几拍内拿到路径，
    // 第一帧就是隐藏状态，不会闪。超出则交给后面的 layout-change 兜底。
    const chase = (leafEl, depth) => {
      let target = null;
      this.app.workspace.iterateAllLeaves(l => { if (l.containerEl === leafEl) target = l; });
      if (target && mark(target)) return;
      if (depth < 6) window.queueMicrotask(() => chase(leafEl, depth + 1));
    };

    const host = this.app.workspace.containerEl || document.body;
    const pending = new Set();
    const flush = () => {
      if (!pending.size) return;
      const batch = Array.from(pending);
      pending.clear();
      for (const el of batch) {
        const leafEl = el.closest ? el.closest('.workspace-leaf') : null;
        if (leafEl) chase(leafEl, 0);
      }
    };

    const mo = new MutationObserver(records => {
      let touched = false;
      for (const r of records) {
        for (const node of r.addedNodes) {
          if (node.nodeType !== 1) continue;
          const el = node;
          if (el.matches && (el.matches('.workspace-leaf') || el.matches('.workspace-leaf-content') ||
              el.querySelector && el.querySelector('.markdown-preview-view, .markdown-reading-view, .markdown-source-view'))) {
            pending.add(el);
            touched = true;
          }
        }
      }
      if (touched) flush();
    });
    mo.observe(host, { childList: true, subtree: true });
    this.register(() => mo.disconnect());

    // 兜底：叶子建立、切换标签、打开文件后再校验一次。
    // 换文件时必须重算，否则类会残留在这个标签上，把别的笔记标题也藏掉。
    this.registerEvent(this.app.workspace.on('layout-change', () => {
      window.queueMicrotask(() => this.app.workspace.iterateAllLeaves(mark));
    }));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => {
      window.queueMicrotask(() => this.app.workspace.iterateAllLeaves(mark));
    }));
    this.registerEvent(this.app.workspace.on('file-open', () => {
      // 同一标签内换文件不会触发 active-leaf-change，必须单独听。
      window.queueMicrotask(() => this.app.workspace.iterateAllLeaves(mark));
    }));
  }

  // 给工作台页面挂一层独立背景 surface。
  //
  // 为什么必须独立成层：内容层 .atrium 在「滚动内容」里，滚动容器只在 padding box
  // 内绘制，padding box 不含滚动条，所以背景到不了滚动条下方。
  // .atrium-hero-surface 直接挂在 .markdown-preview-view 上，不在内容流里，
  // 滚动条浮在它上面。
  //
  // 内容仍由 .atrium 承担；这一层只负责背景（图片/视频），纯装饰、不接收事件。
  mountStudioSurface(view) {
    // 页面类挂滚动容器，背景层挂 containerEl（宽度含滚动条槽）。
    const scroller = this.resolvePreviewHost(view) || view.containerEl;
    const surfaceHost = (view.previewMode && view.previewMode.containerEl) || scroller;
    if (!scroller || !surfaceHost) return;
    this.markPageHost(scroller, 'is-atrium-page');
    let surface = surfaceHost.querySelector('.atrium-hero-surface.studio-surface');
    if (!surface) {
      surface = surfaceHost.createDiv({ cls: 'atrium-hero-surface studio-surface' });
      // 插到内容之前，保证背景在内容之下、且在滚动内容之外。
      if (surfaceHost.firstChild) surfaceHost.insertBefore(surface, surfaceHost.firstChild);
    }
    this.pruneStaleSurfaces(surface, surfaceHost.closest('.workspace-leaf-content') || surfaceHost);
    this.applyBackground(surface);
    this.applyHeroTone(surface);
    const video = surface.querySelector('.js-home-video');
    if (video) {
      this.layoutHomeVideoCrop(surface);
      this.playHomeVideo(video);
    }
    this.observeLibraryResize(surface);
  }

  // 工作台未固定时，用户在同一标签里点开别的笔记，Obsidian 会复用同一个 MarkdownView。
  // 背景 surface 和页面类（is-atrium-page 等）是挂在视图/预览容器上的，不会随笔记
  // 正文一起被清掉；如果不主动摘除，新笔记就会继续带着工作台背景和透明样式。
  clearStudioSurface(view, leaf) {
    const roots = [];
    const addRoot = node => {
      if (node && !roots.includes(node)) roots.push(node);
    };
    addRoot(leaf && leaf.containerEl);
    addRoot(view && view.containerEl);
    addRoot(view && view.previewMode && view.previewMode.containerEl);
    const scroller = view ? this.resolvePreviewHost(view) : null;
    addRoot(scroller);

    for (const root of roots) {
      if (root.querySelectorAll) {
        for (const surface of root.querySelectorAll('.atrium-hero-surface')) {
          const video = surface.querySelector && surface.querySelector('video');
          if (video) { try { video.pause(); } catch (_) {} }
          if (surface.parentElement) surface.parentElement.removeChild(surface);
        }
        for (const host of root.querySelectorAll('.markdown-preview-view, .markdown-reading-view')) {
          host.classList.remove('is-atrium-page', 'is-hero-dark');
          if (host.style) host.style.removeProperty('--atrium-hero-h');
        }
      }
      if (root.classList) {
        root.classList.remove('is-atrium-page', 'is-hero-dark');
        if (root.style) root.style.removeProperty('--atrium-hero-h');
      }
      const leafContent = root.querySelector && root.querySelector('.workspace-leaf-content');
      if (leafContent && leafContent.classList) leafContent.classList.remove('atrium-no-title');
    }

    // 兜底清掉旧版可能挂在滚动容器父级上的页面类。
    if (scroller && scroller.parentElement) {
      let p = scroller;
      for (let i = 0; i < 3 && p && p.classList; i++, p = p.parentElement) {
        p.classList.remove('is-atrium-page', 'is-hero-dark');
        if (p.style) p.style.removeProperty('--atrium-hero-h');
      }
    }
    if (leaf && leaf.containerEl) {
      const host = leaf.containerEl.querySelector('.workspace-leaf-content') || leaf.containerEl;
      if (host && host.classList) host.classList.remove('atrium-no-title');
    }
  }

  removeAtriumExportActions(view) {
    if (!view || !view._atriumExportActions) return;
    const els = Array.isArray(view._atriumActionEls) ? view._atriumActionEls : [];
    if (!els.length) return;
    for (const el of els) {
      try {
        if (el && el.parentElement) el.parentElement.removeChild(el);
        else if (el && typeof el.remove === 'function') el.remove();
      } catch (_) {}
    }
    view._atriumActionEls = [];
    view._atriumExportActions = false;
  }

  decorateMarkdownViews() {
    this.app.workspace.iterateAllLeaves(leaf => {
      const view = leaf.view;
      if (!view || view.getViewType() !== 'markdown') return;
      const file = view.file;
      const homePath = normalizePath(this.settings.home || '');
      // 工作台首页：挂独立背景层，让背景能铺到滚动条下方。
      if (file && file.extension === 'md' && file.path === homePath) {
        // 这个视图如果之前展示过普通笔记，先把导出按钮摘掉，避免工作台页眉多出两个按钮。
        this.removeAtriumExportActions(view);
        this.mountStudioSurface(view);
        return;
      }
      // 不是工作台：撤掉工作台留下的背景层与页面类（同一标签换文件时必须清理）。
      this.clearStudioSurface(view, leaf);
      if (!file || file.extension !== 'md') return;
      if (view._atriumExportActions) return;
      if (typeof view.addAction !== 'function') return;
      const templates = normalizePath(this.settings.templatesFolder || PATHS.templates);
      if (file.path.startsWith(`${PATHS.studio}/`) || file.path.startsWith(`${templates}/`)) return;
      view._atriumExportActions = true;
      const actionEls = [];
      const helpAction = view.addAction('help-circle', '导出说明', () => this.openGuide('导出'));
      const zipAction = view.addAction('download', '导出', () => {
        const current = view.file;
        if (current && current.extension === 'md') this.exportNoteZip(current);
      });
      if (helpAction) actionEls.push(helpAction);
      if (zipAction) actionEls.push(zipAction);
      view._atriumActionEls = actionEls;
    });
  }

  decorateSidenotes(el) {
    if (!el || typeof el.closest !== 'function') return;
    if (!el.closest('.article') && !el.classList.contains('article')) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || node.nodeValue.indexOf('^[') === -1) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest('code, pre, .atrium-sidenote')) continue;
      nodes.push(node);
    }
    for (const textNode of nodes) {
      const text = textNode.nodeValue;
      const re = /\^\[([^\]\n]+)\]/g;
      if (!re.test(text)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let match;
      while ((match = re.exec(text))) {
        if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        const span = document.createElement('span');
        span.className = 'atrium-sidenote';
        span.textContent = match[1];
        frag.appendChild(span);
        last = match.index + match[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      textNode.parentNode.replaceChild(frag, textNode);
    }
  }

  attachmentDomain(path) {
    const parts = String(path || '').split('/');
    if (parts.length < 2) return '';                 // 库根目录下的笔记，无领域
    const top = parts[0];
    if (!top || top.startsWith('.')) return '';
    if (this.systemNames().has(top)) return '';      // 模板、附件根等系统目录
    const root = this.app.vault.getRoot();
    const folder = (root.children || []).find(c => c instanceof TFolder && c.name === top);
    return folder ? top : '';
  }

  noteAttachmentFolder(notePath) {
    const domain = this.attachmentDomain(notePath);
    const base = (notePath || '').split('/').pop().replace(/\.(md|canvas)$/i, '');
    return normalizePath(`${this.settings.attachmentRoot}/${domain}/${this.cleanName(base)}`);
  }

  isMediaAttachment(name, mime) {
    if (/^(image|audio|video)\//i.test(mime || '')) return true;
    return /\.(png|jpe?g|gif|webp|svg|bmp|avif|tiff?|mp4|webm|mov|mkv|mp3|wav|m4a|ogg|flac|pdf)$/i.test(name || '');
  }

  attachmentLabel(name) {
    const raw = String(name || '').replace(/\.[^.]+$/, '').trim();
    // Clipboard screenshots often arrive as image.png / blob / empty name.
    if (!raw || /^(image|blob|clipboard|screenshot|pasted\s*image.*)$/i.test(raw)) return '截图';
    return (this.cleanName(raw).slice(0, 40) || '附件').trim() || '附件';
  }

  async uniqueAttachmentPath(folder, label, ext) {
    const base = `${this.stamp()}-${label}`;
    let candidate = normalizePath(`${folder}/${base}.${ext}`);
    let i = 2;
    while (this.app.vault.getAbstractFileByPath(candidate)) {
      candidate = normalizePath(`${folder}/${base}-${i++}.${ext}`);
    }
    return candidate;
  }

  attachmentFilesFrom(evt, mode) {
    const data = mode === 'paste' ? evt.clipboardData : evt.dataTransfer;
    if (!data) return [];
    const files = data.files ? Array.from(data.files) : [];
    if (files.length) return files;
    // Some platforms expose pasted images only through items.
    const items = data.items ? Array.from(data.items) : [];
    return items.map(item => (item.kind === 'file' ? item.getAsFile() : null)).filter(Boolean);
  }

  handleAttachmentInput(evt, editor, info, mode) {
    if (!this.settings.autoFileAttachments || !editor) return;
    const notePath = info?.file?.path || info?.path;
    if (!notePath || !notePath.endsWith('.md')) return;
    const files = this.attachmentFilesFrom(evt, mode);
    if (!files.length) return;
    if (!files.every(file => this.isMediaAttachment(file.name, file.type))) return;
    // 不属于任何顶层文件夹的笔记（库根散笔记、模板）不接管，交回 Obsidian 原生行为。
    if (!this.attachmentDomain(notePath)) {
      new Notice('这篇笔记在库根目录，附件将按 Obsidian 默认位置保存');
      return;
    }
    evt.preventDefault();
    evt.stopPropagation();
    if (mode === 'drop' && typeof editor.posAtCoords === 'function') {
      try {
        const pos = editor.posAtCoords({ x: evt.clientX, y: evt.clientY });
        if (pos) editor.setCursor(pos);
      } catch (_) {}
    }
    this.fileAttachments(files, editor, notePath).catch(error => {
      console.error('Atrium attachment filing failed', error);
      new Notice('附件保存失败，已保留原文件');
    });
  }

  async fileAttachments(files, editor, notePath) {
    const folder = this.noteAttachmentFolder(notePath);
    this._suspendDashRefresh = true;
    const links = [];
    try {
      await this.ensureFolder(folder);
      for (const file of files) {
        const ext = (String(file.name || '').match(/\.([^.]+)$/) || [])[1] || 'png';
        const label = this.attachmentLabel(file.name);
        const target = await this.uniqueAttachmentPath(folder, label, ext.toLowerCase());
        const created = await this.app.vault.createBinary(target, await file.arrayBuffer());
        links.push({ file: created, name: created.name });
      }
    } finally {
      this.endDashSuspend(400);
    }
    if (!links.length) return;
    const embeddable = /\.(png|jpe?g|gif|webp|svg|bmp|avif|tiff?|mp4|webm|mov|mkv|mp3|wav|m4a|ogg|flac|pdf)$/i;
    const parts = links.map(({ file, name }) =>
      `${embeddable.test(name) ? '!' : ''}${this.app.fileManager.generateMarkdownLink(file, notePath)}`);
    editor.replaceSelection(parts.join('\n'));
  }

  async trashFile(file) {
    if (!(file instanceof TFile) && !(file instanceof TFolder)) return false;
    try {
      if (typeof this.app.vault.trash === 'function') await this.app.vault.trash(file, false);
      else await this.app.vault.delete(file);
      return true;
    } catch (e) {
      console.error('Atrium trash failed', e);
      return false;
    }
  }

  isRehouseAttachment(file) {
    const root = normalizePath(this.settings.attachmentRoot || PATHS.attachments);
    return file instanceof TFile && file.path.startsWith(`${root}/`) &&
      !this.isProtectedScanPath(file.path) && !['md', 'canvas'].includes(file.extension.toLowerCase());
  }

  rehousePathKey(path) {
    return normalizePath(path).normalize('NFC').toLowerCase();
  }

  async buildAttachmentReferenceIndex(exclude = '') {
    const metadata = this.app.metadataCache;
    const refs = new Map(), protectedPaths = new Set(), canvasText = [];
    const revision = this._attachmentReferenceRevision;
    let ready = Boolean(metadata.resolvedLinks) && !this._attachmentDirtyNotes?.size;
    const protect = path => {
      if (typeof path === 'string' && path.trim()) protectedPaths.add(this.rehousePathKey(path));
    };
    const add = (target, source, count) => {
      if (!refs.has(target)) refs.set(target, new Map());
      refs.get(target).set(source, count);
    };
    protect(this.settings.homeBackgroundPath);
    for (const [source, targets] of Object.entries(metadata.resolvedLinks || {})) {
      if (source === exclude) continue;
      for (const [target, count] of Object.entries(targets || {})) {
        add(normalizePath(target), source, count);
      }
    }
    const files = this.app.vault.getFiles();
    await Promise.all(files.filter(file => file.path !== exclude && ['md', 'canvas'].includes(file.extension)).map(async file => {
      const path = file.path;
      if (file.extension === 'canvas') {
        try {
          const contents = await this.app.vault.read(file);
          const data = JSON.parse(contents);
          if (!Array.isArray(data.nodes)) throw new Error('无效的 Canvas 节点');
          for (const node of data.nodes) if (node?.type === 'file') {
            if (typeof node.file !== 'string') throw new Error('无效的 Canvas 文件路径');
            protect(node.file);
          }
          // Text nodes may embed attachments without appearing in resolvedLinks.
          canvasText.push(contents.normalize('NFC').toLowerCase());
        } catch (_) { ready = false; }
        if (file.path !== path) ready = false;
        return;
      }
      const cache = metadata.getFileCache(file);
      if (!cache) ready = false;
      const bg = cache?.frontmatter?.['背景'];
      for (const value of Array.isArray(bg) ? bg : [bg]) {
        if (typeof value !== 'string') continue;
        const link = value.replace(/^!?\[\[|\]\]$/g, '').split('|')[0];
        protect(link);
        protect(metadata.getFirstLinkpathDest(link, path)?.path);
      }
      // Cross-check the two cache views; ambiguous updates are not safe to migrate.
      const counts = new Map();
      for (const entry of [...(cache?.links || []), ...(cache?.embeds || []), ...(cache?.frontmatterLinks || [])]) {
        const target = metadata.getFirstLinkpathDest(entry.link, path);
        if (this.isRehouseAttachment(target)) counts.set(target.path, (counts.get(target.path) || 0) + 1);
      }
      const resolved = metadata.resolvedLinks?.[path] || {};
      for (const [target, count] of counts) {
        if (!resolved[target]) add(target, path, count);
        if (resolved[target] !== count) protect(target);
      }
      for (const target of Object.keys(resolved)) {
        if (this.isRehouseAttachment(this.app.vault.getAbstractFileByPath(target)) && !counts.has(target)) protect(target);
      }
    }));
    return { refs, protectedPaths, canvasText, ready: ready && revision === this._attachmentReferenceRevision };
  }

  rehouseProtection(file, index) {
    const templates = normalizePath(this.settings.templatesFolder || PATHS.templates);
    if (file.path.startsWith(`${templates}/`) || this.isProtectedScanPath(file.path)) return '系统目录';
    if (/^Home-Background(?:-|$)/i.test(file.basename) || index.protectedPaths.has(this.rehousePathKey(file.path))) return '背景、Canvas 或引用待确认';
    const name = file.name.normalize('NFC').toLowerCase();
    if (index.canvasText.some(text => text.includes(name) || text.includes(JSON.stringify(name).slice(1, -1)))) return 'Canvas 引用';
    return '';
  }

  rehouseFolder(note) {
    return normalizePath(`${this.settings.attachmentRoot || PATHS.attachments}/${this.attachmentDomain(note.path)}/${this.cleanName(note.basename)}`);
  }

  rehouseFileName(file) {
    const ext = file.extension;
    // Obsidian native paste: "Pasted image 20261208184941.png" -> "20261208-184941-截图.png"
    const native = /^Pasted\s+(image|video|audio|file)\s+(\d{14})$/i.exec(file.basename);
    if (native) {
      const d = native[2];
      const label = { image: '截图', video: '录屏', audio: '录音', file: '文件' }[native[1].toLowerCase()] || '附件';
      return `${d.slice(0, 8)}-${d.slice(8)}-${label}.${ext}`;
    }
    // Old organizer always used the containing note folder as the prefix.
    const prefix = `${file.parent?.name || ''}-`;
    if (!file.parent || !file.basename.startsWith(prefix)) return file.name;
    const rest = file.basename.slice(prefix.length);
    return /^\d{8}-\d{6}(?:-.+)?$/.test(rest) ? `${rest}.${ext}` : file.name;
  }

  async planAttachmentRehouse() {
    const index = await this.buildAttachmentReferenceIndex();
    const files = this.app.vault.getAllLoadedFiles();
    const occupied = new Map(files.map(file => [this.rehousePathKey(file.path), file.path]));
    const noteFolders = new Map(), targetCounts = new Map(), fileNames = new Map(), proposedNames = new Map();
    for (const file of files) if (file instanceof TFile) {
      const key = this.rehousePathKey(file.name);
      fileNames.set(key, (fileNames.get(key) || 0) + 1);
    }
    for (const note of this.app.vault.getMarkdownFiles()) {
      const key = this.rehousePathKey(this.rehouseFolder(note));
      noteFolders.set(key, (noteFolders.get(key) || 0) + 1);
    }
    const proposed = [], skipped = [];
    const skip = (file, reason) => skipped.push({ from: file.path, reason });
    const sharedFolder = normalizePath(`${this.settings.attachmentRoot || PATHS.attachments}/${PATHS.sharedAttachments}`);
    for (const file of files) {
      if (!this.isRehouseAttachment(file)) continue;
      const protection = this.rehouseProtection(file, index);
      if (protection) { skip(file, protection); continue; }
      const owners = index.refs.get(file.path);
      if (!owners?.size) { skip(file, '没有可确认的引用'); continue; }
      if (!index.ready) { skip(file, '引用索引未就绪或 Canvas 无法读取'); continue; }
      const name = this.rehouseFileName(file);
      const nameKey = this.rehousePathKey(name);
      let folder = '';
      let owner = '';
      let count = 0;
      let shared = false;
      if (owners.size > 1) {
        // 被多篇笔记同时引用的附件不属于任何单一笔记，统一进共享附件目录。
        shared = true;
        folder = sharedFolder;
        count = [...owners.values()].reduce((sum, n) => sum + n, 0);
      } else {
        const [[ownerPath, ownerCount]] = owners;
        const note = this.app.vault.getAbstractFileByPath(ownerPath);
        const templates = normalizePath(this.settings.templatesFolder || PATHS.templates);
        if (!(note instanceof TFile) || note.extension !== 'md' || this.isProtectedScanPath(ownerPath) || ownerPath.startsWith(`${templates}/`)) {
          skip(file, '没有可迁移的 Markdown 归属'); continue;
        }
        if (!this.attachmentDomain(note.path)) { skip(file, '所属笔记不在任何顶层文件夹下'); continue; }
        folder = this.rehouseFolder(note);
        owner = ownerPath;
        count = ownerCount;
      }
      const to = normalizePath(`${folder}/${name}`);
      if (file.path === to) continue;
      if (noteFolders.get(this.rehousePathKey(folder)) > 1) { skip(file, '同名笔记共用目标目录'); continue; }
      if (occupied.has(this.rehousePathKey(to))) { skip(file, '目标路径已占用或大小写冲突'); continue; }
      if (!this.rehouseParentsAvailable(to, occupied)) { skip(file, '上级目录冲突'); continue; }
      if (fileNames.get(nameKey) > Number(nameKey === this.rehousePathKey(file.name))) { skip(file, '库中同名附件会使短链接产生歧义'); continue; }
      proposedNames.set(nameKey, (proposedNames.get(nameKey) || 0) + 1);
      proposed.push({ from: file.path, to, owner, count, shared, file, mtime: file.stat.mtime, size: file.stat.size });
      const key = this.rehousePathKey(to);
      targetCounts.set(key, (targetCounts.get(key) || 0) + 1);
    }
    const moves = proposed.filter(item => {
      if (targetCounts.get(this.rehousePathKey(item.to)) === 1 &&
          proposedNames.get(this.rehousePathKey(item.to.split('/').pop())) === 1) return true;
      skipped.push({ from: item.from, reason: '本批次目标重名' });
      return false;
    });
    return { moves, skipped, ready: index.ready };
  }

  rehouseParentsAvailable(path, occupied) {
    const parts = path.split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i++) {
      const parent = parts.slice(0, i).join('/');
      const existing = occupied.get(this.rehousePathKey(parent));
      if (existing && (existing !== parent || !(this.app.vault.getAbstractFileByPath(existing) instanceof TFolder))) return false;
    }
    return true;
  }

  async openAttachmentRehouse() {
    if (this._rehouseOpening || this._rehouseModal || this._rehouseRunning) return;
    this._rehouseOpening = true;
    try {
      const plan = await this.planAttachmentRehouse();
      this._rehouseModal = new AtriumAttachmentRehouseModal(this.app, this, plan);
      this._rehouseModal.open();
    } catch (error) {
      this._rehouseModal = null;
      new Notice(`无法预览附件归位：${error.message}`);
    } finally {
      this._rehouseOpening = false;
    }
  }

  async verifyAttachmentRehouse(item) {
    const metadata = this.app.metadataCache;
    const deadline = Date.now() + 4000;
    do {
      const target = this.app.vault.getAbstractFileByPath(item.to);
      const resolved = metadata.resolvedLinks || {};
      if (target === item.file) {
        if (item.shared) {
          // 共享附件：确认所有引用者的链接都已指向新路径，且旧路径不再被解析。
          let total = 0;
          let stale = false;
          for (const [source, targets] of Object.entries(resolved)) {
            if (targets?.[item.to]) total += targets[item.to];
            if (targets?.[item.from]) { stale = true; break; }
          }
          if (!stale && total === item.count) return true;
        } else {
          const owner = this.app.vault.getAbstractFileByPath(item.owner);
          if (owner instanceof TFile && !this._attachmentDirtyNotes?.has(owner)) {
            const cache = metadata.getFileCache(owner);
            const count = [...(cache?.links || []), ...(cache?.embeds || []), ...(cache?.frontmatterLinks || [])]
              .filter(entry => metadata.getFirstLinkpathDest(entry.link, owner.path) === target).length;
            const own = resolved[item.owner] || {};
            if (count === item.count && own[item.to] === item.count && !own[item.from]) return true;
          }
        }
      }
      await new Promise(resolve => window.setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    return false;
  }

  async applyAttachmentRehouse(chosen, controls = {}) {
    if (this._rehouseRunning || this._attachmentAutoTrash || this._attachmentCleaning) throw new Error('已有附件操作正在执行');
    // getConfig supplies the effective Obsidian setting, including in-memory changes.
    const linksEnabled = () => this.app.vault.getConfig?.('alwaysUpdateLinks') === true;
    if (!linksEnabled()) throw new Error('请先启用 Obsidian「始终更新内部链接」');
    this._rehouseRunning = true;
    const result = { verified: 0, issues: [], stopped: false, journalPath: '' };
    const adapter = this.app.vault.adapter;
    const journal = { startedAt: new Date().toISOString(), entries: [] };
    const flush = () => adapter.write(result.journalPath, JSON.stringify(journal, null, 2));
    try {
      const approved = new Map((await this.planAttachmentRehouse()).moves.map(item => [item.from, item]));
      for (let i = 0; i < chosen.length; i++) {
        if (controls.shouldStop?.()) { result.stopped = true; break; }
        const item = chosen[i];
        controls.onProgress?.(i, chosen.length);
        const skip = reason => result.issues.push({ from: item.from, reason });
        if (!linksEnabled()) { skip('自动更新链接已关闭'); result.stopped = true; break; }
        const current = approved.get(item.from);
        if (!current || current.file !== item.file || current.owner !== item.owner || current.to !== item.to ||
            current.count !== item.count || current.size !== item.size || current.mtime !== item.mtime) {
          skip('文件、归属或目标与预览不同，已跳过');
          continue;
        }
        if (controls.shouldStop?.()) { result.stopped = true; break; }
        if (!result.journalPath) {
          const path = `${this.pluginDataDir()}/附件归位-${Date.now()}.json`;
          if (await adapter.exists(path)) throw new Error('恢复记录已存在，请重新执行');
          result.journalPath = path;
        }
        const entry = { from: item.from, to: item.to, owner: item.owner, status: 'pending' };
        journal.entries.push(entry);
        await flush();
        try {
          await this.ensureFolder(item.to.split('/').slice(0, -1).join('/'));
          const occupied = new Map(this.app.vault.getAllLoadedFiles().map(file => [this.rehousePathKey(file.path), file.path]));
          const onDisk = await adapter.exists(item.to);
          const revision = this._attachmentReferenceRevision;
          const latest = (await this.planAttachmentRehouse()).moves.find(move => move.from === item.from);
          if (!linksEnabled() || controls.shouldStop?.() || revision !== this._attachmentReferenceRevision ||
              !latest || latest.owner !== item.owner || latest.count !== item.count || latest.to !== item.to ||
              this.app.vault.getAbstractFileByPath(item.from) !== item.file ||
              item.file.stat.mtime !== item.mtime || item.file.stat.size !== item.size ||
              occupied.has(this.rehousePathKey(item.to)) || onDisk || !this.rehouseParentsAvailable(item.to, occupied)) {
            entry.status = 'skipped';
            entry.reason = '设置、文件或目标已变化，或用户已停止';
            skip(entry.reason);
            await flush();
            continue;
          }
          await this.app.fileManager.renameFile(item.file, item.to);
          entry.status = 'moved';
          await flush();
          if (!await this.verifyAttachmentRehouse(item)) throw new Error('无法验证链接；请按恢复记录检查此项');
          entry.status = 'verified';
          result.verified++;
        } catch (error) {
          entry.actualPath = item.file.path;
          entry.status = 'needs-review';
          entry.reason = error.message;
          skip(entry.reason);
          result.stopped = true;
        }
        await flush();
        controls.onProgress?.(i + 1, chosen.length);
        if (result.stopped) break;
      }
      return result;
    } catch (error) {
      if (!result.journalPath) throw error;
      result.stopped = true;
      result.issues.push({ from: result.journalPath, reason: `操作已停止，请核对恢复记录：${error.message}` });
      return result;
    } finally {
      this._rehouseRunning = false;
      if (this._rehouseRefreshPending) {
        this._rehouseRefreshPending = false;
        this.scheduleDynamicRefresh('structure');
      }
    }
  }

  async trashUniqueAttachments(deletedPath, paths) {
    if (this._rehouseRunning || this._attachmentAutoTrash || this._attachmentCleaning) return;
    this._attachmentAutoTrash = true;
    try {
      // Never infer ownership from a folder or resolve a deleted note's short links again.
      if (this.app.vault.getAbstractFileByPath(deletedPath)) return;
      for (const path of paths) {
        const index = await this.buildAttachmentReferenceIndex(deletedPath);
        if (!index.ready || this.app.vault.getAbstractFileByPath(deletedPath)) return;
        const file = this.app.vault.getAbstractFileByPath(path);
        if (this.isRehouseAttachment(file) && !this.rehouseProtection(file, index) && !index.refs.has(path)) {
          // Trash is recoverable; do not fall back to permanent deletion.
          if (typeof this.app.vault.trash === 'function') await this.app.vault.trash(file, false);
        }
      }
    } finally {
      this._attachmentAutoTrash = false;
    }
  }

  async sweepOldBackgrounds() {
    const current = normalizePath(this.settings.homeBackgroundPath || '');
    const folder = this.backgroundFolder();
    const dir = this.app.vault.getAbstractFileByPath(folder);
    if (!(dir instanceof TFolder)) return;
    for (const child of dir.children || []) {
      if (!(child instanceof TFile)) continue;
      if (!child.basename.startsWith('Home-Background')) continue;
      if (normalizePath(child.path) === current) continue;
      await this.trashFile(child);
    }
  }

  collectNoteAttachments(file) {
    const paths = new Set();
    const cache = this.app.metadataCache.getFileCache(file) || {};
    for (const emb of cache.embeds || []) {
      const dest = this.app.metadataCache.getFirstLinkpathDest(emb.link, file.path);
      if (dest instanceof TFile && !['md', 'canvas'].includes(dest.extension)) paths.add(dest.path);
    }
    const dir = this.app.vault.getAbstractFileByPath(this.noteAttachmentFolder(file.path));
    const walk = node => {
      for (const child of node.children || []) {
        if (child instanceof TFolder) walk(child);
        else if (child instanceof TFile && !['md', 'canvas'].includes(child.extension)) paths.add(child.path);
      }
    };
    if (dir instanceof TFolder) walk(dir);
    return [...paths].map(p => this.app.vault.getAbstractFileByPath(p)).filter(f => f instanceof TFile);
  }

  rewriteExportMarkdown(markdown, attachments) {
    let text = markdown;
    const used = new Set();
    for (const att of attachments) {
      let name = att.name;
      let n = 2;
      while (used.has(name)) {
        const dot = att.name.lastIndexOf('.');
        name = dot > 0 ? `${att.name.slice(0, dot)}-${n}${att.name.slice(dot)}` : `${att.name}-${n}`;
        n += 1;
      }
      used.add(name);
      att.exportName = name;
      const tokens = [att.name];
      if (att.basename && att.basename !== att.name) tokens.push(att.basename);
      for (const token of tokens) {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        text = text.replace(new RegExp(`!\\[\\[${escaped}(\\|[^\\]]*)?\\]\\]`, 'g'), (_m, size) => `![[附件/${name}${size || ''}]]`);
      }
      const fileName = att.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`\\[\\[${fileName}(\\|[^\\]]*)?\\]\\]`, 'g'), (_m, size) => `[[附件/${name}${size || ''}]]`);
    }
    return text;
  }

  async saveSettingsAndRefresh() {
    await this.saveData(this.settings);
    this.applyInternalNavVisibility();
    this.refreshOpenDashboards();
  }

  refreshOpenDashboards() {
    const hosts = new Set();
    for (const wrap of this.liveDashboards()) {
      const host = wrap && wrap.parentElement;
      if (host && !hosts.has(host)) hosts.add(host);
    }
    for (const host of hosts) {
      this.renderDashboard(host).catch(err => console.error('Atrium dashboard refresh failed', err));
    }
  }

  // 导出：写进库内 _导出/，不碰系统下载目录。
  // 早先这里 require('fs'/'os') 直接写 ~/Downloads：移动端完全不可用，
  // Windows 上 Downloads 被 OneDrive 重定向时还会静默失败。
  async exportNoteZip(file) {
    if (!(file instanceof TFile)) return;
    const attachments = this.collectNoteAttachments(file);
    const markdown = this.rewriteExportMarkdown(await this.app.vault.read(file), attachments);
    const entries = [{ name: file.name, data: utf8Bytes(markdown) }];
    for (const att of attachments) {
      const bytes = await this.app.vault.readBinary(att);
      entries.push({ name: `附件/${att.exportName || att.name}`, data: new Uint8Array(bytes) });
    }
    let zip;
    try {
      zip = zipStore(entries);
    } catch (e) {
      console.error('Atrium export failed', e);
      new Notice('打包失败：内容过大或附件无法读取');
      return;
    }

    const folder = normalizePath(PATHS.exports);
    const safe = this.cleanName(file.basename);
    try {
      await this.ensureFolder(folder);
      // 同名时补时间戳，不覆盖上一次导出的结果。
      let out = normalizePath(`${folder}/${safe}.zip`);
      if (this.app.vault.getAbstractFileByPath(out)) out = normalizePath(`${folder}/${safe}-${this.stamp()}.zip`);
      await this.app.vault.adapter.writeBinary(out, zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength));
      new Notice(`已导出到 ${out}`, 6000);
    } catch (e) {
      console.error('Atrium export failed', e);
      new Notice('导出失败：无法写入 _导出 目录');
    }
  }
};


const HOW_TO = PATHS.howTo;

// 内置常见状态的默认图标；在办入口的图标可以在设置里逐条覆盖。
const STATUS_ICONS = {
  '待整理': 'inbox',
  '进行中': 'pencil',
  '复盘中': 'refresh-cw',
  '已完成': 'check-circle',
  '已发布': 'send'
};

class AtriumBackgroundCropModal extends Modal {
  constructor(app, file, aspect, opts = {}) {
    super(app);
    this.file = file;
    this.aspect = aspect > 0.2 ? aspect : 3;
    this.isVideo = !!opts.video;
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }

  onOpen() {
    this.modalEl.addClass('atrium-crop-modal');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText('选取背景区域');
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('p', {
      cls: 'atrium-crop-hint',
      text: this.isVideo
        ? '视频可边播边选。拖动选框移动，拖四个角缩放；选中的区域会铺满工作台顶部。'
        : '拖动选框移动，拖四个角缩放。选中的区域会铺满工作台顶部。'
    });
    const stage = contentEl.createDiv({ cls: 'atrium-crop-stage' });
    const media = this.isVideo
      ? stage.createEl('video', { attr: { muted: '', playsinline: '', loop: '', autoplay: '' } })
      : stage.createEl('img', { attr: { alt: '' } });
    if (this.isVideo) {
      media.muted = true;
      media.defaultMuted = true;
      media.loop = true;
      media.autoplay = true;
      media.playsInline = true;
      media.preload = 'auto';
    }
    const box = stage.createDiv({ cls: 'atrium-crop-box' });
    ['nw', 'ne', 'sw', 'se'].forEach(name => {
      box.createDiv({ cls: `atrium-crop-handle is-${name}`, attr: { 'data-handle': name } });
    });
    const buttons = contentEl.createDiv({ cls: 'atrium-crop-actions' });
    const cancel = buttons.createEl('button', { text: '取消', attr: { type: 'button' } });
    const ok = buttons.createEl('button', { text: '使用这个区域', cls: 'mod-cta', attr: { type: 'button' } });
    ok.disabled = true;
    cancel.addEventListener('click', () => this.close());

    const url = URL.createObjectURL(this.file);
    this._url = url;
    const crop = { x: 0, y: 0, w: 0, h: 0 };
    let dispW = 0;
    let dispH = 0;
    const minSize = 72;
    const paint = () => {
      box.style.left = `${crop.x}px`;
      box.style.top = `${crop.y}px`;
      box.style.width = `${crop.w}px`;
      box.style.height = `${crop.h}px`;
    };
    const clampCrop = () => {
      crop.w = Math.max(minSize, Math.min(crop.w, dispW));
      crop.h = crop.w / this.aspect;
      if (crop.h > dispH) {
        crop.h = dispH;
        crop.w = crop.h * this.aspect;
      }
      crop.x = Math.max(0, Math.min(crop.x, dispW - crop.w));
      crop.y = Math.max(0, Math.min(crop.y, dispH - crop.h));
    };
    const fitMedia = (naturalW, naturalH) => {
      const maxW = Math.min(720, window.innerWidth - 80);
      const maxH = Math.min(460, window.innerHeight - 240);
      const scale = Math.min(maxW / naturalW, maxH / naturalH, 1);
      dispW = Math.max(1, Math.round(naturalW * scale));
      dispH = Math.max(1, Math.round(naturalH * scale));
      stage.style.width = `${dispW}px`;
      stage.style.height = `${dispH}px`;
      media.style.width = `${dispW}px`;
      media.style.height = `${dispH}px`;
      if (dispW / dispH > this.aspect) {
        crop.h = dispH;
        crop.w = crop.h * this.aspect;
      } else {
        crop.w = dispW;
        crop.h = crop.w / this.aspect;
      }
      crop.x = (dispW - crop.w) / 2;
      crop.y = (dispH - crop.h) / 2;
      clampCrop();
      paint();
      ok.disabled = false;
    };

    if (this.isVideo) {
      media.addEventListener('loadedmetadata', () => {
        fitMedia(media.videoWidth || 1, media.videoHeight || 1);
        media.play().catch(() => {});
      });
    } else {
      media.addEventListener('load', () => fitMedia(media.naturalWidth || 1, media.naturalHeight || 1));
    }
    media.src = url;

    const drag = (startEvent, onMove) => {
      startEvent.preventDefault();
      startEvent.stopPropagation();
      const pointerId = startEvent.pointerId;
      const move = ev => { if (ev.pointerId === pointerId) onMove(ev); };
      const up = ev => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    };

    box.addEventListener('pointerdown', evt => {
      const handle = evt.target.closest('[data-handle]');
      if (handle) {
        const corner = handle.getAttribute('data-handle');
        const start = { x: evt.clientX, y: evt.clientY, crop: { ...crop } };
        drag(evt, ev => {
          const dx = ev.clientX - start.x;
          const dy = ev.clientY - start.y;
          const delta = corner === 'nw' || corner === 'se' ? (dx + dy) / 2 : (dx - dy) / 2;
          const sign = corner === 'nw' || corner === 'sw' ? -1 : 1;
          let w = start.crop.w + sign * delta;
          let h = w / this.aspect;
          const right = corner.includes('w') ? start.crop.x + start.crop.w : null;
          const bottom = corner.includes('n') ? start.crop.y + start.crop.h : null;
          crop.w = w;
          crop.h = h;
          crop.x = right == null ? start.crop.x : right - w;
          crop.y = bottom == null ? start.crop.y : bottom - h;
          clampCrop();
          if (right != null) crop.x = right - crop.w;
          if (bottom != null) crop.y = bottom - crop.h;
          crop.x = Math.max(0, Math.min(crop.x, dispW - crop.w));
          crop.y = Math.max(0, Math.min(crop.y, dispH - crop.h));
          paint();
        });
        return;
      }
      const origin = { x: evt.clientX, y: evt.clientY, cx: crop.x, cy: crop.y };
      drag(evt, ev => {
        crop.x = origin.cx + ev.clientX - origin.x;
        crop.y = origin.cy + ev.clientY - origin.y;
        clampCrop();
        paint();
      });
    });

    ok.addEventListener('click', () => {
      if (!dispW) return;
      if (this.isVideo) {
        if (!media.videoWidth) return;
        this.done = true;
        this.resolve({
          crop: {
            x: crop.x / dispW,
            y: crop.y / dispH,
            w: crop.w / dispW,
            h: crop.h / dispH
          }
        });
        this.close();
        return;
      }
      if (!media.naturalWidth) return;
      const sx = (crop.x / dispW) * media.naturalWidth;
      const sy = (crop.y / dispH) * media.naturalHeight;
      const sw = (crop.w / dispW) * media.naturalWidth;
      const sh = (crop.h / dispH) * media.naturalHeight;
      const maxOut = 2400;
      let outW = Math.max(1, Math.round(sw));
      let outH = Math.max(1, Math.round(sh));
      if (outW > maxOut) {
        outH = Math.max(1, Math.round(outH * maxOut / outW));
        outW = maxOut;
      }
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(media, sx, sy, sw, sh, 0, 0, outW, outH);
      canvas.toBlob(blob => {
        this.done = true;
        this.resolve({ blob });
        this.close();
      }, 'image/jpeg', 0.92);
    });
  }
  onClose() {
    if (this._url) URL.revokeObjectURL(this._url);
    if (!this.done) { this.done = true; this.resolve(null); }
    this.contentEl.empty();
  }
}

class AtriumAttachmentRehouseModal extends Modal {
  constructor(app, plugin, plan) {
    super(app);
    this.plugin = plugin;
    this.plan = plan;
  }

  onOpen() {
    this.titleEl.setText('归位整理');
    this.modalEl.addClass('atrium-attach-report-shell');
    this.modalEl.addClass('atrium-dialog');
    const el = this.contentEl;
    el.addClass('atrium-attach-report-modal');
    el.createDiv({ cls: 'atrium-modal-hint', text: this.plan.ready
      ? '早先插入的附件可能还留在旧目录、带着 Pasted image 这类原生名。这里把它们移回所属笔记的文件夹，能识别的顺手改成时间戳命名。只移动，不删除。'
      : 'Obsidian 还没读完附件的引用关系，暂时分不清附件属于哪篇笔记，列不出清单。等它读完再打开就行。' });
    const status = el.createDiv({ cls: 'atrium-attach-time', attr: { 'aria-live': 'polite' } });
    const summary = el.createDiv({ cls: 'atrium-attach-summary' });
    const addStat = label => {
      const item = summary.createDiv({ cls: 'atrium-attach-stat' });
      item.createDiv({ cls: 'atrium-attach-stat-label', text: label });
      return item.createDiv({ cls: 'atrium-attach-stat-value', text: '0' });
    };
    const availableValue = addStat('可归位');
    const selectedValue = addStat('已选');
    const skippedValue = addStat('跳过');
    const addSection = (title, tip) => {
      const section = el.createDiv({ cls: 'atrium-attach-section' });
      const head = section.createDiv({ cls: 'atrium-attach-section-head' });
      head.createSpan({ cls: 'atrium-attach-section-title', text: title });
      if (tip) {
        head.createSpan({ cls: 'atrium-attach-section-sep', text: '|' });
        head.createSpan({ cls: 'atrium-attach-section-tip', text: tip });
      }
      return section;
    };
    const section = addSection('待归位', '还在旧目录、等着挪回所属笔记');
    const list = section.createDiv({ cls: 'atrium-attach-list is-tall' });
    const selections = this.plan.moves.map(item => {
      const row = list.createEl('label', { cls: 'atrium-attach-row is-select' });
      const check = row.createEl('input', { attr: { type: 'checkbox' } });
      const body = row.createDiv({ cls: 'atrium-attach-row-body' });
      body.createDiv({ cls: 'atrium-attach-row-source', text: item.from });
      body.createDiv({ cls: 'atrium-attach-row-target', text: `归到：${item.to}${item.shared ? '（共享）' : ''}` });
      return { item, check };
    });
    if (!selections.length) section.createDiv({ cls: 'atrium-attach-empty', text: '没有可归位的附件。' });
    const skipSection = el.createDiv({ cls: 'atrium-attach-section' });
    const skipFold = skipSection.createEl('details', { cls: 'atrium-attach-fold' });
    const skipHead = skipFold.createEl('summary', { cls: 'atrium-attach-fold-head' });
    skipHead.createSpan({ cls: 'atrium-attach-fold-chevron' });
    skipHead.createSpan({ cls: 'atrium-attach-section-title', text: '跳过' });
    skipHead.createSpan({ cls: 'atrium-attach-fold-count', text: `${this.plan.skipped.length} 项` });
    const skipBody = skipFold.createDiv({ cls: 'atrium-attach-fold-body' });
    if (!this.plan.skipped.length) skipBody.createDiv({ cls: 'atrium-attach-empty', text: '这次没有跳过的附件。' });
    else {
      const skipped = skipBody.createDiv({ cls: 'atrium-attach-list' });
      for (const item of this.plan.skipped) {
        const row = skipped.createDiv({ cls: 'atrium-attach-row' });
        row.createDiv({ cls: 'atrium-attach-row-source', text: item.from });
        row.createDiv({ cls: 'atrium-attach-row-target', text: item.reason });
      }
    }
    const actions = el.createDiv({ cls: 'atrium-modal-actions' });
    const select = actions.createEl('button', { text: '全选 / 清空' });
    select.disabled = !selections.length;
    const run = actions.createEl('button', { text: '执行归位', cls: 'mod-cta' });
    const update = () => {
      const count = selections.filter(({ check }) => check.checked).length;
      run.disabled = !count || !this.plan.ready;
      run.setText(`执行归位（${count}）`);
      availableValue.setText(String(selections.length));
      selectedValue.setText(String(count));
      skippedValue.setText(String(this.plan.skipped.length));
      if (!this.running) status.setText(`可归位 ${selections.length} 项，已选 ${count} 项`);
    };
    for (const { check } of selections) check.addEventListener('change', update);
    select.addEventListener('click', () => {
      const checked = selections.some(({ check }) => !check.checked);
      for (const { check } of selections) check.checked = checked;
      update();
    });
    run.addEventListener('click', async () => {
      if (this.running) return;
      const chosen = selections.filter(({ check }) => check.checked).map(({ item }) => item);
      if (!chosen.length) return;
      this.running = true;
      for (const { check } of selections) check.disabled = true;
      run.disabled = select.disabled = true;
      status.setText('归位中：0 / ' + chosen.length + '；关闭窗口会在完成当前项后停止');
      try {
        const result = await this.plugin.applyAttachmentRehouse(chosen, {
          shouldStop: () => this.stopRequested,
          onProgress: (done, total) => status.setText(`归位中：${done} / ${total}；关闭窗口会在完成当前项后停止`)
        });
        this.running = false;
        status.setText(`已验证 ${result.verified} 项；跳过或失败 ${result.issues.length} 项${result.stopped ? '；已停止' : ''}。`);
        run.setText('完成');
        run.disabled = false;
        run.addEventListener('click', () => this.close(), { once: true });
        if (result.issues.length || result.journalPath) {
          const resultSection = addSection('本次结果', '按恢复记录可核对旧、新路径');
          const rows = resultSection.createDiv({ cls: 'atrium-attach-list' });
          for (const issue of result.issues) {
            const row = rows.createDiv({ cls: 'atrium-attach-row' });
            row.createDiv({ cls: 'atrium-attach-row-source', text: issue.from });
            row.createDiv({ cls: 'atrium-attach-row-target', text: issue.reason });
          }
          if (result.journalPath) rows.createDiv({ cls: 'atrium-attach-row', text: `恢复记录：${result.journalPath}` });
        }
      } catch (error) {
        this.running = false;
        status.setText(`未能执行：${error.message}`);
        run.setText('执行归位');
        run.disabled = false;
      }
    });
    update();
  }

  onClose() {
    this.stopRequested = true;
    if (this.plugin._rehouseModal === this) this.plugin._rehouseModal = null;
    this.contentEl.empty();
  }
}

class AtriumAttachmentReportModal extends Modal {
  constructor(app, plugin, report, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.report = report || {};
    this.opts = opts;
    this._parked = false;
    this._leafRef = null;
  }

  homePath() {
    return normalizePath((this.plugin && this.plugin.settings && this.plugin.settings.home) || PATHS.home);
  }

  isHomeLeaf(leaf) {
    if (!leaf || !leaf.view) return false;
    const file = leaf.view.file;
    if (file && file.path === this.homePath()) return true;
    try {
      return !!(leaf.view.containerEl && leaf.view.containerEl.querySelector('.atrium'));
    } catch (_) {
      return false;
    }
  }

  parkForOtherTabs() {
    if (!this.containerEl) return;
    this._parked = true;
    this.containerEl.addClass('is-parked');
    if (this._leafRef) return;
    this._leafRef = this.app.workspace.on('active-leaf-change', leaf => {
      if (!this._parked || !this.containerEl) return;
      if (this.isHomeLeaf(leaf || this.app.workspace.activeLeaf)) {
        this.containerEl.removeClass('is-parked');
        this._parked = false;
      } else {
        this.containerEl.addClass('is-parked');
      }
    });
  }

  async openNoteBeside(path) {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (!(file instanceof TFile)) {
      new Notice(`找不到：${path}`);
      return;
    }
    this.parkForOtherTabs();
    const leaf = this.app.workspace.getLeaf('tab');
    await leaf.openFile(file);
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
  }

  bindTrashMenu(row, path, kind, group = null) {
    row.addEventListener('contextmenu', evt => {
      evt.preventDefault();
      evt.stopPropagation();
      const menu = new Menu();
      menu.addItem(item => item.setTitle('移入回收站').setIcon('trash-2').onClick(async () => {
        const label = kind === 'folder' ? '空白目录' : (kind === 'empty' || kind === 'file' ? '空白文件' : '项目');
        const confirm = new AtriumConfirmModal(this.app, `移入回收站？`, `“${path}”会作为${label}移入回收站，可恢复。`, '移入回收站');
        confirm.open();
        if (!(await confirm.promise)) return;
        const abs = this.app.vault.getAbstractFileByPath(normalizePath(path));
        if (!abs) {
          new Notice('已经不存在了');
        } else {
          if (this.plugin._rehouseRunning || this.plugin._attachmentCleaning || this.plugin._attachmentAutoTrash) {
            new Notice('已有附件操作正在执行');
            return;
          }
          this.plugin._attachmentCleaning = true;
          let ok;
          try { ok = await this.plugin.trashFile(abs); }
          finally { this.plugin._attachmentCleaning = false; }
          if (!ok) {
            new Notice('移入回收站失败');
            return;
          }
          new Notice('已移入回收站');
        }
        const r = this.report || {};
        const under = (p) => p === path || p.startsWith(`${path}/`);
        r.orphans = (r.orphans || []).filter(p => !under(p));
        r.empties = (r.empties || []).filter(p => !under(p));
        r.emptyFolders = (r.emptyFolders || []).filter(p => !under(p));
        if (group) {
          r.blankGroups = (r.blankGroups || []).filter(g => g.path !== path);
        } else if (this.plugin && typeof this.plugin.buildBlankGroups === 'function') {
          r.blankGroups = this.plugin.buildBlankGroups(
            (r.empties || []).map(p => ({ path: p })),
            (r.emptyFolders || []).map(p => ({ path: p }))
          );
        }
        this.report = r;
        this.render();
      }));
      menu.showAtMouseEvent(evt);
    });
  }

  onOpen() {
    this.modalEl.addClass('atrium-attach-report-shell');
    this.modalEl.addClass('atrium-dialog');
    this.render();
  }

  render() {
    const mode = this.opts.mode || 'report';
    const r = this.report || {};
    const cleaned = !!r.cleaned;
    this.titleEl.setText(
      cleaned ? '检查清理结果'
        : mode === 'clean' ? (this.opts.title || '检查清理')
          : (this.opts.title || '附件报告')
    );

    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-attach-report-modal');

    if (mode === 'clean' || cleaned) {
      contentEl.createDiv({
        cls: 'atrium-modal-hint',
        text: '孤儿附件、0 字节空白文件与空文件夹会移入 .trash，可以从回收站恢复。失效引用不进回收站——那些是笔记里链着、文件却已经不在的链接，得去对应笔记里改掉，或者把附件补回来。'
      });
    }

    if (r.scannedAt) {
      contentEl.createDiv({ cls: 'atrium-attach-time', text: `扫描时间 ${r.scannedAt}` });
    }

    const summary = contentEl.createDiv({ cls: 'atrium-attach-summary' });
    const addStat = (label, value) => {
      const item = summary.createDiv({ cls: 'atrium-attach-stat' });
      item.createDiv({ cls: 'atrium-attach-stat-label', text: label });
      item.createDiv({ cls: 'atrium-attach-stat-value', text: String(value) });
    };
    const orphans = r.orphans || [];
    const empties = r.empties || [];
    const emptyFolders = r.emptyFolders || [];
    const blankGroups = r.blankGroups || (this.plugin && this.plugin.buildBlankGroups
      ? this.plugin.buildBlankGroups(empties.map(p => ({ path: p })), emptyFolders.map(p => ({ path: p })))
      : []);
    const cleanCount = new Set([
      ...orphans,
      ...blankGroups.map(g => g.path)
    ]).size;
    addStat('附件', r.attachments || 0);
    addStat('孤儿', orphans.length);
    addStat('空白', empties.length + emptyFolders.length);
    addStat('失效引用', (r.broken || []).length);
    if (cleaned) addStat('本次移入回收站', (r.moved || []).length);

    const addSection = (title, tip) => {
      const section = contentEl.createDiv({ cls: 'atrium-attach-section' });
      const head = section.createDiv({ cls: 'atrium-attach-section-head' });
      head.createSpan({ cls: 'atrium-attach-section-title', text: title });
      if (tip) {
        head.createSpan({ cls: 'atrium-attach-section-sep', text: '|' });
        head.createSpan({ cls: 'atrium-attach-section-tip', text: tip });
      }
      return section;
    };

    const orphanSection = addSection('孤儿附件', '库里有文件、没人引用');
    if (!orphans.length) orphanSection.createDiv({ cls: 'atrium-attach-empty', text: '没有孤儿附件。' });
    else {
      const list = orphanSection.createDiv({ cls: 'atrium-attach-list' });
      orphans.forEach(path => {
        const row = list.createDiv({ cls: 'atrium-attach-row', text: path });
        this.bindTrashMenu(row, path, 'orphan');
      });
    }

    const blankSection = addSection('空白', '0 字节文件，或整棵目录下只有空白');
    if (!blankGroups.length) blankSection.createDiv({ cls: 'atrium-attach-empty', text: '没有空白文件或空文件夹。' });
    else {
      const list = blankSection.createDiv({ cls: 'atrium-attach-list' });
      blankGroups.forEach(group => {
        const label = this.plugin.blankGroupLabel(group);
        const row = list.createDiv({ cls: 'atrium-attach-row', text: label });
        this.bindTrashMenu(row, group.path, group.kind === 'file' ? 'file' : 'folder', group);
      });
    }

    const brokenSection = addSection('失效引用', '笔记里链着、文件却不在');
    const broken = r.broken || [];
    if (!broken.length) brokenSection.createDiv({ cls: 'atrium-attach-empty', text: '没有失效引用。' });
    else {
      const list = brokenSection.createDiv({ cls: 'atrium-attach-list' });
      broken.forEach(item => {
        const row = list.createDiv({ cls: 'atrium-attach-row is-broken' });
        const body = row.createDiv({ cls: 'atrium-attach-row-body' });
        body.createDiv({ cls: 'atrium-attach-row-source', text: item.source });
        body.createDiv({ cls: 'atrium-attach-row-target', text: `缺少附件：${item.target}` });
        const openBtn = row.createEl('button', {
          cls: 'atrium-attach-open',
          text: '打开笔记',
          attr: { type: 'button', 'aria-label': `打开笔记：${item.source}` }
        });
        openBtn.addEventListener('click', async evt => {
          evt.preventDefault();
          evt.stopPropagation();
          await this.openNoteBeside(item.source);
        });
      });
    }

    if (cleaned) {
      const cleanSection = addSection('本次清理', '已移入 .trash，可从回收站恢复');
      const moved = r.moved || [];
      if (!moved.length) cleanSection.createDiv({ cls: 'atrium-attach-empty', text: '没有可清理的项目。' });
      else {
        const list = cleanSection.createDiv({ cls: 'atrium-attach-list' });
        moved.forEach(x => list.createDiv({ cls: 'atrium-attach-row', text: `${x[0]} → ${x[1]}` }));
      }
      const failed = r.failed || [];
      if (failed.length) {
        const failSection = addSection('本次失败', '已跳过，未移入回收站');
        const list = failSection.createDiv({ cls: 'atrium-attach-list' });
        failed.forEach(item => {
          const row = list.createDiv({ cls: 'atrium-attach-row is-broken' });
          row.createDiv({ text: `${item.path}（${item.reason}）` });
        });
      }
    }

    const actions = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    if (mode === 'clean' && !cleaned) {
      const cancel = actions.createEl('button', { text: '取消' });
      const run = actions.createEl('button', {
        text: cleanCount ? `执行清理（${cleanCount}）` : '执行清理',
        cls: 'mod-cta'
      });
      cancel.addEventListener('click', () => this.close());
      run.disabled = !cleanCount;
      run.addEventListener('click', async () => {
        if (this._cleaning) return;
        this._cleaning = true;
        run.disabled = true;
        run.setText('清理中…');
        if (this.plugin) this.plugin._suspendDashRefresh = true;
        try {
          const result = await this.plugin.writeAttachmentReport(true, { open: false });
          this.report = result || this.report;
          this.render();
        } finally {
          this._cleaning = false;
          if (this.plugin) {
            this.plugin.endDashSuspend(400);
          }
        }
      });
      return;
    }

    const close = actions.createEl('button', { text: '关闭', cls: 'mod-cta' });
    close.addEventListener('click', () => this.close());
  }

  onClose() {
    if (this._leafRef) {
      try { this.app.workspace.offref(this._leafRef); } catch (_) {}
      this._leafRef = null;
    }
    if (this.containerEl) this.containerEl.removeClass('is-parked');
    this._parked = false;
    this.contentEl.empty();
  }
}

class AtriumAttachmentUsageModal extends Modal {
  constructor(app, plugin, seg, total) {
    super(app);
    this.plugin = plugin;
    this.seg = seg || {};
    this.total = total || 0;
  }

  onOpen() {
    this.modalEl.addClass('atrium-dialog');
    this.modalEl.addClass('atrium-attach-usage-shell');
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-attach-usage-modal');

    const seg = this.seg;
    const files = Array.isArray(seg.files) ? seg.files : [];
    const pct = this.total > 0 ? ((seg.size || 0) / this.total) * 100 : 0;
    this.titleEl.setText(`${seg.ext || '附件'} · ${files.length} 个 · ${this.plugin.formatBytes(seg.size)}`);

    contentEl.createDiv({
      cls: 'atrium-modal-hint',
      text: `占附件总量 ${pct.toFixed(1)}%。按体积从大到小排序，点一行在系统资源管理器中定位。`
    });

    const list = contentEl.createDiv({ cls: 'atrium-attach-list' });
    if (!files.length) {
      list.createDiv({ cls: 'atrium-attach-empty', text: '这一类没有文件。' });
      return;
    }
    for (const f of files) {
      const row = list.createDiv({ cls: 'atrium-attach-row atrium-attach-usage-row' });
      row.createSpan({ cls: 'atrium-attach-usage-name', text: f.name || f.path });
      row.createSpan({ cls: 'atrium-attach-usage-size', text: this.plugin.formatBytes(f.size) });
      row.addEventListener('click', evt => {
        evt.preventDefault(); evt.stopPropagation();
        this.plugin.showInFileExplorer({ path: f.path });
      });
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

class AtriumPickModal extends Modal {
  constructor(app, title, options, opts = {}) {
    super(app);
    this.titleText = title;
    this.options = options || [];
    this.opts = opts;
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }

  templateIcon(label) {
    const key = String(label || '').replace(/模板$/, '');
    const map = {
      '灵感': 'sparkles',
      '资料': 'library',
      '文章': 'file-pen',
      '项目': 'folder-kanban',
      '读书': 'book-open',
      '笔记': 'file-text'
    };
    return map[key] || 'file-plus';
  }

  onOpen() {
    this.modalEl.addClass('atrium-pick-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText(this.titleText);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-pick-modal');

    // 弹窗宽度跟随选项数量：1 个卡片时紧凑，多了再变宽，最多 560px。
    const count = Math.max(0, this.options.length);
    let pickWidth = count <= 1 ? 236 : Math.min(560, Math.max(346, count * 156 + 34));
    if (this.opts.hint) pickWidth = Math.max(pickWidth, 420);
    this.modalEl.style.setProperty('--atrium-pick-w', `${pickWidth}px`);

    if (this.opts.hint) {
      contentEl.createDiv({ cls: 'atrium-pick-hint', text: this.opts.hint });
    }
    const list = contentEl.createDiv({ cls: 'atrium-pick-list' });
    if (!this.options.length) {
      list.createDiv({ cls: 'atrium-pick-empty', text: '这里还没有可选的文件夹或模板。' });
      return;
    }
    for (const opt of this.options) {
      const btn = list.createEl('button', {
        cls: 'atrium-pick-item',
        // 不写 title：卡片下方已经有文字标签，再写 title 会触发 Windows 自带悬停提示。
        attr: { type: 'button', 'aria-label': opt.label }
      });
      const icon = btn.createDiv({ cls: 'atrium-pick-item-icon' });
      setIcon(icon, opt.icon || this.templateIcon(opt.label));
      btn.createDiv({ cls: 'atrium-pick-item-title', text: opt.label });
      if (opt.desc) btn.createDiv({ cls: 'atrium-pick-item-desc', text: opt.desc });
      btn.addEventListener('click', () => {
        this.done = true;
        this.resolve(opt.id);
        this.close();
      });
    }
  }
  onClose() {
    if (!this.done) { this.done = true; this.resolve(null); }
    this.contentEl.empty();
  }
}

class AtriumPathSetupModal extends Modal {
  constructor(app, plugin, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.opts = opts;
    this.done = false;
    this.promise = new Promise(resolve => { this.resolve = resolve; });
  }

  onOpen() {
    this.modalEl.addClass('atrium-path-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText(this.opts.title || '先设置路径');
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-path-modal');
    contentEl.createDiv({ cls: 'atrium-modal-hint atrium-path-hint', text: this.opts.message || '' });
    const field = this.plugin.pathSettingMeta(this.opts.folderKey || '');
    const card = contentEl.createDiv({ cls: 'atrium-path-card' });
    card.createDiv({ cls: 'atrium-path-card-step', text: '设置位置' });
    card.createDiv({
      cls: 'atrium-path-card-path',
      text: this.opts.settingPath || (field ? `设置 → 第三方插件 → Atrium → ${field.name}` : '设置 → 第三方插件 → Atrium')
    });
    if (field) {
      card.createDiv({ cls: 'atrium-path-card-current', text: `当前状态：${this.plugin.pathStatusText(field.key)}` });
    }
    const actions = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    const cancel = actions.createEl('button', { text: '稍后再说', attr: { type: 'button' } });
    const go = actions.createEl('button', { text: '去设置', cls: 'mod-cta', attr: { type: 'button' } });
    cancel.addEventListener('click', () => { this.done = true; this.resolve(false); this.close(); });
    go.addEventListener('click', () => {
      this.done = true;
      this.resolve(true);
      this.close();
      this.plugin.openPluginSettings();
    });
  }

  onClose() {
    if (!this.done) { this.done = true; this.resolve(false); }
    this.contentEl.empty();
  }
}

class AtriumGuideModal extends Modal {
  constructor(app, plugin, section) {
    super(app);
    this.plugin = plugin;
    this.section = section;
  }
  async onOpen() {
    this.modalEl.addClass('atrium-guide-shell');
    this.modalEl.addClass('atrium-dialog');
    this.titleEl.setText(this.section);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('atrium-guide-modal');
    const file = this.app.vault.getAbstractFileByPath(HOW_TO);
    const raw = file instanceof TFile ? await this.app.vault.read(file) : '';
    const part = this.plugin.guideSection(raw, this.section);
    const body = contentEl.createDiv({ cls: 'atrium-guide-body' });
    await MarkdownRenderer.render(this.app, part, body, HOW_TO, this.plugin);
    const actions = contentEl.createDiv({ cls: 'atrium-modal-actions' });
    const edit = actions.createEl('button', { text: '编辑说明' });
    const close = actions.createEl('button', { text: '关闭', cls: 'mod-cta' });
    edit.addEventListener('click', async () => {
      this.close();
      await this.plugin.editGuide(this.section);
    });
    close.addEventListener('click', () => this.close());
  }
  onClose() { this.contentEl.empty(); }
}

class AtriumMapView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.mapState = { kind: 'folder', path: '' };
  }
  getViewType() { return 'atrium-map'; }
  getDisplayText() {
    if (this.mapState.kind === 'status') return this.mapState.status || '在办';
    const path = this.mapState.path || '';
    return path.split('/').filter(Boolean).pop() || '地图';
  }
  getIcon() { return this.mapState.kind === 'status' ? 'list-checks' : 'folder'; }
  getState() { return Object.assign({}, this.mapState); }
  async setState(state) {
    this.mapState = Object.assign({ kind: 'folder', path: '' }, state || {});
    await this.render();
  }
  async onOpen() { await this.render(); }
  async onClose() { this.contentEl.empty(); }
  async render() {
    this.contentEl.empty();
    this.contentEl.addClass('atrium-map-view');
    await this.plugin.renderMap(this.contentEl, this.mapState);
  }
}

function systemNames(plugin) {
  const s = (plugin && plugin.settings) || {};
  const names = new Set([
    PATHS.studio, PATHS.exports, PATHS.moduleExports, PATHS.keptAttachments,
    '.trash', '.obsidian'
  ]);
  const addTop = value => {
    const p = normalizePath(String(value || ''));
    if (!p) return;
    names.add(p);
    names.add(p.split('/')[0]);
  };
  addTop(s.home || PATHS.home);
  addTop(s.templatesFolder || PATHS.templates);
  addTop(s.attachmentRoot || PATHS.attachments);
  return names;
}

function frontmatterValue(text, key) {
  const m = String(text || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return '';
  const line = m[1].split(/\r?\n/).find(l => l.startsWith(`${key}:`));
  if (!line) return '';
  return line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '');
}

function crc32(buf) {
  if (!crc32.table) {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    crc32.table = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crc32.table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const d = date || new Date();
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
  const day = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, day };
}

// UTF-8 编码：移动端没有 Node Buffer，统一走 TextEncoder。
function utf8Bytes(text) {
  const s = String(text == null ? '' : text);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
  // 极老 Electron 兜底：先转义再取码位。
  const escaped = unescape(encodeURIComponent(s));
  const out = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i++) out[i] = escaped.charCodeAt(i);
  return out;
}

function concatBytes(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function zipStore(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const { time, day } = dosDateTime(new Date());
  for (const entry of entries) {
    const name = utf8Bytes(String(entry.name).replace(/\\/g, '/'));
    const data = entry.data instanceof Uint8Array ? entry.data : utf8Bytes(entry.data);
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, day, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    locals.push(local, data);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, day, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length + data.length;
  }

  const centralBytes = concatBytes(centrals);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralBytes.length, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  return concatBytes(locals.concat([centralBytes, end]));
}



class AtriumSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  async persist() {
    await this.plugin.saveSettingsAndRefresh();
  }

  captureScrollPositions() {
    const list = [];
    let el = this.containerEl;
    for (let depth = 0; depth < 8 && el; depth++, el = el.parentElement) {
      if (typeof el.scrollTop === 'number' && el.scrollTop > 0) list.push([el, el.scrollTop]);
    }
    return list;
  }

  restoreScrollPositions(list) {
    for (const pair of list || []) {
      const el = pair[0];
      if (el && el.isConnected !== false) el.scrollTop = pair[1];
    }
  }

  display() {
    const { containerEl } = this;
    const plugin = this.plugin;
    const s = plugin.settings;
    // 重绘设置页前记住滚动位置，避免添加/删除/排序/开关后整页跳回顶部。
    const scrollPositions = this.captureScrollPositions();
    containerEl.empty();
    // 不要把自定义宽度/容器查询直接加在 Obsidian 的 .vertical-tab-content 滚动容器上，
    // 否则在 Obsidian 新版设置窗口放大时会把原生的 flex/container 布局压塌。
    containerEl.removeClass('atrium-settings');
    const page = containerEl.createDiv({ cls: 'atrium-settings' });

    const section = (title, hint) => {
      page.createEl('h2', { cls: 'atrium-settings-heading', text: title });
      if (hint) page.createDiv({ cls: 'atrium-settings-hint', text: hint });
    };
    const markIconButton = btn => {
      if (btn && btn.buttonEl && typeof btn.buttonEl.addClass === 'function') btn.buttonEl.addClass('atrium-icon-btn');
    };
    const iconButton = (parent, icon, tooltip, onClick) => {
      const btn = parent.createEl('button', { cls: 'atrium-icon-btn', attr: { type: 'button', 'aria-label': tooltip } });
      setIcon(btn, icon);
      btn.addEventListener('click', evt => {
        evt.preventDefault();
        onClick();
      });
      return btn;
    };
    const inputField = (parent, labelText, placeholder, value, onInput) => {
      const field = parent.createDiv({ cls: 'atrium-field' });
      field.createDiv({ cls: 'atrium-field-label', text: labelText });
      const input = field.createEl('input', { type: 'text', cls: 'atrium-input', attr: { placeholder } });
      input.value = value || '';
      input.addEventListener('input', () => onInput(input.value));
      return input;
    };

    // 图标按钮共用的弹出选择面板：点图标展开，选完自动收起。
    if (this._atriumDocClick) document.removeEventListener('click', this._atriumDocClick);
    let openIconPopover = null;
    const closeIconPopover = () => {
      if (!openIconPopover) return;
      try { openIconPopover.remove(); } catch (_) {}
      openIconPopover = null;
      page.querySelectorAll('.atrium-type-icon-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
    };
    this._atriumDocClick = evt => {
      if (!openIconPopover) return;
      const t = evt.target;
      if (openIconPopover.contains(t)) return;
      if (t && t.closest && t.closest('.atrium-type-icon-btn')) return;
      closeIconPopover();
    };
    document.addEventListener('click', this._atriumDocClick);
    const makeIconButton = (host, iconId, iconList, onPick, ariaLabel = '更换图标') => {
      const btn = host.createEl('button', {
        cls: 'atrium-type-icon-btn',
        attr: { type: 'button', 'aria-label': ariaLabel, 'aria-expanded': 'false' }
      });
      let current = iconId || (iconList[0] && iconList[0].id) || 'file-text';
      const paint = id => {
        btn.empty();
        setIcon(btn, id);
        const caret = btn.createSpan({ cls: 'atrium-type-icon-caret' });
        setIcon(caret, 'chevron-down');
      };
      paint(current);
      btn.addEventListener('click', evt => {
        evt.preventDefault();
        evt.stopPropagation();
        const sameOpen = openIconPopover && openIconPopover._atriumOwner === btn;
        closeIconPopover();
        if (sameOpen) return;
        const card = (btn.closest && btn.closest('.atrium-type-card, .atrium-settings-card')) || host;
        const pop = card.createDiv({ cls: 'atrium-icon-popover', attr: { role: 'group', 'aria-label': '选择图标' } });
        pop._atriumOwner = btn;
        const picker = pop.createDiv({ cls: 'atrium-icon-picker' });
        for (const iconDef of iconList) {
          const selected = current === iconDef.id;
          const choice = picker.createEl('button', {
            cls: `atrium-icon-choice${selected ? ' is-selected' : ''}`,
            attr: { type: 'button', 'aria-label': iconDef.label, 'aria-pressed': selected ? 'true' : 'false' }
          });
          setIcon(choice, iconDef.id);
          choice.addEventListener('click', evt2 => {
            evt2.preventDefault();
            evt2.stopPropagation();
            current = iconDef.id;
            paint(iconDef.id);
            onPick(iconDef.id);
            closeIconPopover();
          });
        }
        openIconPopover = pop;
        btn.setAttribute('aria-expanded', 'true');
      });
      return btn;
    };

    // 名称
    section('名称');
    new Setting(page)
      .setName('页眉小字')
      .setDesc('页眉上方的小字')
      .addText(text => text
        .setPlaceholder('ATRIUM')
        .setValue(s.kicker || '')
        .onChange(async value => {
          s.kicker = value.trim();
          await this.persist();
        }));
    new Setting(page)
      .setName('页眉大标题')
      .setDesc('工作台主标题')
      .addText(text => text
        .setPlaceholder('工作台')
        .setValue(s.title || '')
        .onChange(async value => {
          s.title = value.trim();
          await this.persist();
        }));

    // 在办入口
    section('在办入口', '显示在首页顶部的那排状态入口。点击左侧图标可更换图标，右上角可调整顺序或删除。');
    const scan = plugin.scanStatusValues();
    const currentEntrances = Array.isArray(s.entrances) ? s.entrances : [];
    if (!currentEntrances.length) {
      page.createDiv({
        cls: 'atrium-settings-empty',
        text: '还没有在办入口，从下方添加一个状态（与笔记属性里的「状态」一致）。'
      });
    }
    const addEntrance = async status => {
      const name = String(status || '').trim();
      if (!name) return;
      if (!Array.isArray(s.entrances)) s.entrances = [];
      if (!s.entrances.some(e => e && e.status === name)) {
        s.entrances.push({ status: name, label: name, icon: STATUS_ICONS[name] || 'inbox' });
      }
      await this.persist();
      this.display();
    };
    currentEntrances.forEach(ent => {
      if (!ent || !ent.status) return;
      const status = ent.status;
      const count = scan.get(status) || 0;
      const card = page.createDiv({ cls: 'atrium-settings-card atrium-entrance-card is-active' });
      const head = card.createDiv({ cls: 'atrium-type-head' });
      const headMain = head.createDiv({ cls: 'atrium-type-head-main' });
      makeIconButton(headMain, ent.icon || STATUS_ICONS[status] || 'inbox', ATRIUM_PORTAL_ICONS, id => {
        ent.icon = id;
        this.persist();
      }, '更换在办入口图标');
      const nameField = headMain.createDiv({ cls: 'atrium-inline-field' });
      nameField.createDiv({ cls: 'atrium-inline-label', text: '显示名' });
      const nameInput = nameField.createEl('input', {
        type: 'text',
        cls: 'atrium-input',
        attr: { placeholder: status, 'aria-label': `显示名：${status}` }
      });
      nameInput.value = ent.label || '';
      nameInput.addEventListener('input', () => {
        ent.label = nameInput.value.trim() || status;
        this.persist();
      });
      const actions = head.createDiv({ cls: 'atrium-type-actions' });
      const moveEntrance = async delta => {
        const arr = Array.isArray(s.entrances) ? s.entrances : [];
        const i = arr.indexOf(ent);
        const to = i + delta;
        if (i < 0 || to < 0 || to >= arr.length) return;
        const [item] = arr.splice(i, 1);
        arr.splice(to, 0, item);
        await this.persist();
        this.display();
      };
      iconButton(actions, 'arrow-up', '上移', () => moveEntrance(-1));
      iconButton(actions, 'arrow-down', '下移', () => moveEntrance(1));
      iconButton(actions, 'trash-2', '删除（不在首页显示）', async () => {
        s.entrances = (Array.isArray(s.entrances) ? s.entrances : []).filter(e => e && e.status !== status);
        await this.persist();
        this.display();
      });
      const meta = card.createDiv({ cls: 'atrium-entrance-meta' });
      meta.createSpan({ text: `对应笔记属性「状态：${status}」` });
      meta.createSpan({ cls: 'atrium-entrance-count', text: `库里 ${count} 篇` });
    });
    const addCard = page.createDiv({ cls: 'atrium-settings-card is-add' });
    const addRow = addCard.createDiv({ cls: 'atrium-settings-addrow' });
    const addInput = addRow.createEl('input', {
      type: 'text',
      cls: 'atrium-input',
      attr: { placeholder: '填写笔记属性「状态」里的词，如：进行中' }
    });
    const addBtn = addRow.createEl('button', { text: '添加', cls: 'mod-cta', attr: { type: 'button' } });
    const submitAdd = () => {
      const v = addInput.value.trim();
      if (v) addEntrance(v);
    };
    addBtn.addEventListener('click', submitAdd);
    addInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); submitAdd(); }
    });
    const existingStatuses = new Set(currentEntrances.filter(e => e && e.status).map(e => e.status));
    const suggestions = [...scan.keys()].filter(st => !existingStatuses.has(st));
    if (suggestions.length) {
      const sug = addCard.createDiv({ cls: 'atrium-status-suggest' });
      sug.createDiv({ cls: 'atrium-status-suggest-label', text: '库里已有的状态：' });
      for (const st of suggestions) {
        const chip = sug.createEl('button', {
          cls: 'atrium-status-chip',
          text: `${st}（${scan.get(st) || 0} 篇）`,
          attr: { type: 'button', 'aria-label': `添加在办入口：${st}` }
        });
        chip.addEventListener('click', evt => {
          evt.preventDefault();
          addEntrance(st);
        });
      }
    }

    // 新建类型
    section('新建类型', '首页「新建」弹窗里的卡片。模板文件可留空，落点填目标文件夹路径；点击卡片左上角图标可更换。');
    const displayedTypes = plugin.noteTypeEntries();
    if (!displayedTypes.length) {
      page.createDiv({
        cls: 'atrium-settings-empty',
        text: '还没有新建类型，点击下方「添加类型」自定义。'
      });
    }
    displayedTypes.forEach((entry, index) => {
      const card = page.createDiv({ cls: 'atrium-type-card' });
      const head = card.createDiv({ cls: 'atrium-type-head' });
      const headMain = head.createDiv({ cls: 'atrium-type-head-main' });
      makeIconButton(headMain, entry.icon || plugin.noteTypeIcon(entry.label), ATRIUM_NOTE_ICONS, id => {
        const arr = plugin.ensureConfiguredNoteTypes();
        const item = arr[Math.min(index, arr.length - 1)];
        if (item) { item.icon = id; this.persist(); }
      }, '更换新建类型图标');
      const titleEl = headMain.createDiv({ cls: 'atrium-type-title', text: `新建：${entry.label}` });
      const actions = head.createDiv({ cls: 'atrium-type-actions' });
      const moveType = async delta => {
        const arr = plugin.ensureConfiguredNoteTypes();
        const from = Math.min(index, arr.length - 1);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= arr.length) return;
        const [item] = arr.splice(from, 1);
        arr.splice(to, 0, item);
        await this.persist();
        this.display();
      };
      iconButton(actions, 'arrow-up', '上移', () => moveType(-1));
      iconButton(actions, 'arrow-down', '下移', () => moveType(1));
      iconButton(actions, 'trash-2', '删除', async () => {
        const arr = plugin.ensureConfiguredNoteTypes();
        if (index >= 0 && index < arr.length) arr.splice(index, 1);
        await this.persist();
        this.display();
      });
      const mutate = fn => {
        const arr = plugin.ensureConfiguredNoteTypes();
        const item = arr[Math.min(index, arr.length - 1)];
        if (!item) return;
        fn(item);
        this.persist();
      };

      const fields = card.createDiv({ cls: 'atrium-type-fields' });
      const fieldRow = (labelText, placeholder, value, onInput) => {
        const row = fields.createDiv({ cls: 'atrium-inline-field' });
        row.createDiv({ cls: 'atrium-inline-label', text: labelText });
        const input = row.createEl('input', { type: 'text', cls: 'atrium-input', attr: { placeholder } });
        input.value = value || '';
        input.addEventListener('input', () => onInput(input.value));
        return input;
      };
      fieldRow('名称', '如：文章', entry.label, value => {
        titleEl.setText(`新建：${value.trim() || '笔记'}`);
        mutate(item => { item.label = value.trim(); });
      });
      fieldRow('模板文件', '如：模板/文章模板.md（可留空）', entry.template, value => {
        mutate(item => { item.template = value.trim(); });
      });
      fieldRow('落点文件夹', '如：03 产出文章', entry.folder === '/' ? '/' : entry.folder, value => {
        mutate(item => { item.folder = value.trim(); });
      });
    });
    const addTypeWrap = page.createDiv({ cls: 'atrium-type-add' });
    const addTypeBtn = addTypeWrap.createEl('button', { text: '添加类型', attr: { type: 'button' } });
    addTypeBtn.addEventListener('click', async () => {
      const arr = plugin.ensureConfiguredNoteTypes();
      arr.push({ label: '新类型', template: '', folder: '', icon: '' });
      await this.persist();
      this.display();
    });

    // 书架隐藏文件夹
    section('书架隐藏文件夹', '打开开关的文件夹不在书架显示。');
    const root = plugin.app.vault.getRoot();
    const folders = (root.children || [])
      .filter(c => c instanceof TFolder && !c.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
    if (!folders.length) {
      page.createDiv({ cls: 'atrium-settings-empty', text: '库根目录下还没有文件夹。' });
    } else {
      const folderGrid = page.createDiv({ cls: 'atrium-folder-grid' });
      for (const folder of folders) {
        const builtin = plugin.systemNames().has(folder.name);
        const hidden = Array.isArray(s.hiddenFolders) ? s.hiddenFolders : [];
        const isOn = builtin || hidden.includes(folder.name);
        const item = folderGrid.createDiv({ cls: `atrium-folder-item${builtin ? ' is-builtin' : ''}` });
        const info = item.createDiv({ cls: 'atrium-folder-info' });
        info.createDiv({ cls: 'atrium-folder-name', text: folder.name });
        if (builtin) info.createDiv({ cls: 'atrium-folder-badge', text: '内置隐藏' });
        const sw = item.createEl('button', {
          cls: `atrium-switch${isOn ? ' is-on' : ''}`,
          attr: {
            type: 'button',
            role: 'switch',
            'aria-checked': isOn ? 'true' : 'false',
            'aria-label': `在书架隐藏：${folder.name}`
          }
        });
        if (builtin) { sw.disabled = true; sw.setAttribute('aria-disabled', 'true'); continue; }
        sw.addEventListener('click', async () => {
          const list = new Set(Array.isArray(s.hiddenFolders) ? s.hiddenFolders : []);
          if (list.has(folder.name)) list.delete(folder.name); else list.add(folder.name);
          s.hiddenFolders = [...list];
          await this.persist();
          this.display();
        });
      }
    }

    // 路径：直接写路径，和 Obsidian 原生模板位置设置一致。
    section('路径', '直接填写库内路径，留空恢复默认。');
    for (const meta of ATRIUM_PATH_META) {
      new Setting(page)
        .setName(meta.name)
        .setDesc(meta.desc)
        .addText(text => text
          .setPlaceholder(meta.def)
          .setValue(s[meta.key] || '')
          .onChange(async value => {
            s[meta.key] = plugin.normalizePathSetting(meta.key, value, meta.def);
            await this.persist();
          }));
    }

    // 启动与行为
    section('启动与行为');
    new Setting(page)
      .setName('启动时打开工作台')
      .setDesc('打开 Obsidian 时自动显示工作台。')
      .addToggle(toggle => toggle
        .setValue(!!s.openHomeOnStartup)
        .onChange(async value => {
          s.openHomeOnStartup = value;
          await this.persist();
        }));
    new Setting(page)
      .setName('自动归档新附件')
      .setDesc('粘贴或拖入附件时自动命名归档。')
      .addToggle(toggle => toggle
        .setValue(!!s.autoFileAttachments)
        .onChange(async value => {
          s.autoFileAttachments = value;
          await this.persist();
        }));
    page.createDiv({
      cls: 'atrium-settings-footer',
      text: '作者：池外 ChiWai · 非商业许可 PolyForm Noncommercial 1.0.0'
    });
    // 立即恢复并在下一帧再恢复一次，抵消重绘触发的滚动复位。
    const restoreScroll = () => this.restoreScrollPositions(scrollPositions);
    restoreScroll();
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(restoreScroll);
    }
  }

  hide() {
    if (this._atriumDocClick) {
      document.removeEventListener('click', this._atriumDocClick);
      this._atriumDocClick = null;
    }
    super.hide();
  }
}

function register(plugin) {
  plugin.registerView('atrium-map', leaf => new AtriumMapView(leaf, plugin));
  plugin.registerMarkdownPostProcessor(el => plugin.decorateSidenotes(el));
}
