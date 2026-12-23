export const ALLOWED_BLOCKS = ['title', 'subtitle', 'time', 'location', 'intro', 'tips', 'rsvp', 'style'];

export const BLOCK_LABELS = {
  title: '活动标题',
  subtitle: '副标题',
  time: '时间安排',
  location: '活动地点',
  intro: '活动介绍',
  tips: '温馨提醒',
  rsvp: '参加方式',
  style: '页面外观'
};

const TEXT_BLOCKS = new Set(['title', 'subtitle', 'time', 'location', 'intro', 'rsvp']);

export class MemberSessionStore {
  constructor() {
    this.sessions = new Map();
  }

  sanitizeSessionId(rawId) {
    const clean = String(rawId || 'default_member').trim().slice(0, 64);
    return clean || 'default_member';
  }

  formatMember(rec) {
    return {
      sessionId: rec.sessionId,
      name: rec.name,
      tier: rec.tier,
      usedEdits: rec.usedEdits,
      monthlyLimit: rec.monthlyLimit,
      remainingEdits: rec.monthlyLimit === null ? null : Math.max(0, rec.monthlyLimit - rec.usedEdits)
    };
  }

  getOrCreate(rawSessionId) {
    const sessionId = this.sanitizeSessionId(rawSessionId);
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        sessionId,
        name: '社区会员',
        tier: 'pro',
        usedEdits: 0,
        monthlyLimit: null
      });
    }
    return this.formatMember(this.sessions.get(sessionId));
  }

  setTier(rawSessionId, tier) {
    const sessionId = this.sanitizeSessionId(rawSessionId);
    this.getOrCreate(sessionId);
    const rec = this.sessions.get(sessionId);
    const cleanTier = tier === 'free' ? 'free' : 'pro';
    rec.tier = cleanTier;
    rec.monthlyLimit = cleanTier === 'free' ? 20 : null;
    if (cleanTier === 'pro') {
      rec.usedEdits = Math.min(rec.usedEdits, 9999);
    }
    return this.formatMember(rec);
  }

  consumeEdit(rawSessionId) {
    const sessionId = this.sanitizeSessionId(rawSessionId);
    this.getOrCreate(sessionId);
    const rec = this.sessions.get(sessionId);
    if (rec.monthlyLimit !== null && rec.usedEdits >= rec.monthlyLimit) {
      return { allowed: false, member: this.formatMember(rec) };
    }
    rec.usedEdits += 1;
    return { allowed: true, member: this.formatMember(rec) };
  }
}

export function detectConfiguredProvider(env = process.env) {
  const geminiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
  if (geminiKey) {
    return {
      provider: 'gemini',
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
      apiKey: geminiKey
    };
  }
  if (env.ANTHROPIC_API_KEY) {
    return {
      provider: 'claude',
      model: env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest',
      apiKey: env.ANTHROPIC_API_KEY
    };
  }
  if (env.OPENAI_API_KEY) {
    return {
      provider: 'openai',
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      apiKey: env.OPENAI_API_KEY,
      baseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
    };
  }

  return { provider: 'local', model: 'deterministic-rules', apiKey: null };
}

export function extractJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  try {
    const direct = JSON.parse(cleaned);
    return direct && typeof direct === 'object' ? direct : null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      const sliced = JSON.parse(cleaned.slice(start, end + 1));
      return sliced && typeof sliced === 'object' ? sliced : null;
    } catch {
      return null;
    }
  }
}

export function validatePatch(rawPatch) {
  if (!rawPatch || typeof rawPatch !== 'object') return null;
  const blockId = String(rawPatch.blockId || '').trim();
  if (!ALLOWED_BLOCKS.includes(blockId)) return null;

  const summary = String(rawPatch.summary || '').trim().slice(0, 120);
  if (!summary) return null;

  if (blockId === 'style') {
    const patch = { blockId: 'style', summary };
    if (typeof rawPatch.bigFont === 'boolean') {
      patch.bigFont = rawPatch.bigFont;
    }
    if (rawPatch.theme === 'warm' || rawPatch.theme === 'sea') {
      patch.theme = rawPatch.theme;
    }
    if (patch.bigFont === undefined && patch.theme === undefined) return null;
    return patch;
  }

  if (blockId === 'tips') {
    if (!Array.isArray(rawPatch.value)) return null;
    const tips = rawPatch.value
      .map((item) => String(item ?? '').trim().slice(0, 240))
      .filter(Boolean);
    if (tips.length < 1 || tips.length > 12) return null;
    return { blockId: 'tips', value: tips, summary };
  }

  if (TEXT_BLOCKS.has(blockId)) {
    if (typeof rawPatch.value !== 'string') return null;
    const val = rawPatch.value.trim().slice(0, 600);
    if (!val) return null;
    return { blockId, value: val, summary };
  }

  return null;
}

function inferBlockFromPrompt(prompt) {
  if (/字大|放大|大字|字小|恢复字号|标准字/.test(prompt)) return 'style';
  if (/海风|清爽|暖阳|暖色|风格|配色/.test(prompt)) return 'style';
  if (/地点|地址|位置|哪里|公园|活动室|停车|凉亭/.test(prompt)) return 'location';
  if (/时间|周|星期|几点|下午|上午|延长|\d点|[一二三四五六七八九十两]点/.test(prompt)) return 'time';
  if (/副标题/.test(prompt)) return 'subtitle';
  if (/标题/.test(prompt)) return 'title';
  if (/提醒|注意|带|热茶|点心|遮阳|外套/.test(prompt)) return 'tips';
  if (/报名|参加|微信|电话/.test(prompt)) return 'rsvp';
  return 'intro';
}

function extractReplacementValue(prompt) {
  const m1 = prompt.match(/把(.+?)(?:改成|换成|改为|改到)(.+)/);
  if (m1) return { from: m1[1].trim(), to: m1[2].trim().replace(/[。！!]+$/, '') };
  const m2 = prompt.match(/(?:改成|换成|改为|改到|延长到)\s*(.+)/);
  if (m2) return { from: '', to: m2[1].trim().replace(/[。！!]+$/, '') };
  return null;
}

export function applyLocalIntentPatch({ state = {}, targetBlockId = null, selectedText = '', instruction = '' }) {
  const cleanPrompt = String(instruction || '').trim();
  const blockId = ALLOWED_BLOCKS.includes(targetBlockId)
    ? targetBlockId
    : inferBlockFromPrompt(cleanPrompt);

  if (/字大|放大|大字/.test(cleanPrompt)) {
    return validatePatch({
      blockId: 'style',
      bigFont: true,
      summary: '已开启大字模式，文字更好读'
    });
  }
  if (/字小|恢复字号|标准字/.test(cleanPrompt)) {
    return validatePatch({
      blockId: 'style',
      bigFont: false,
      summary: '已切回标准字号'
    });
  }
  if (/海风|清爽/.test(cleanPrompt)) {
    return validatePatch({
      blockId: 'style',
      theme: 'sea',
      summary: '已切换为「清新海风」风格'
    });
  }
  if (/暖阳|暖色/.test(cleanPrompt)) {
    return validatePatch({
      blockId: 'style',
      theme: 'warm',
      summary: '已切换为「暖阳米色」风格'
    });
  }

  if (blockId === 'tips') {
    const currentTips = Array.isArray(state.tips) && state.tips.length > 0
      ? [...state.tips]
      : ['建议穿舒服的平底鞋，海边微风可以带件薄外套'];

    if (/删掉|去掉|不要/.test(cleanPrompt) && currentTips.length > 1) {
      if (selectedText) {
        const idx = currentTips.findIndex((t) => t.includes(selectedText));
        if (idx >= 0) currentTips.splice(idx, 1);
        else currentTips.pop();
      } else {
        currentTips.pop();
      }
      return validatePatch({
        blockId: 'tips',
        value: currentTips,
        summary: '已移除一条温馨提醒'
      });
    }

    if (/简短|精简|短一点/.test(cleanPrompt)) {
      return validatePatch({
        blockId: 'tips',
        value: [
          '穿平底鞋，带件薄外套',
          '可带小狗，现场备有饮水盆',
          '长辈走北门无障碍通道'
        ],
        summary: '已把提醒精简得更好读'
      });
    }

    const newTip = cleanPrompt
      .replace(/^(加一条|增加|加上|提醒)[:：\s]*/, '')
      .replace(/[。！!]+$/, '') || '现场免费提供热茶和小点心';
    currentTips.push(newTip);
    return validatePatch({
      blockId: 'tips',
      value: currentTips,
      summary: `已新增提醒：「${newTip}」`
    });
  }

  const targetKey = TEXT_BLOCKS.has(blockId) ? blockId : 'intro';
  const currentVal = String(state[targetKey] || '');
  const label = BLOCK_LABELS[targetKey] || '内容';
  const rep = extractReplacementValue(cleanPrompt);

  if (rep) {
    if (selectedText && currentVal.includes(selectedText) && !rep.from) {
      return validatePatch({
        blockId: targetKey,
        value: currentVal.replace(selectedText, rep.to),
        summary: `已把「${selectedText}」改为「${rep.to}」`
      });
    }
    if (rep.from && currentVal.includes(rep.from)) {
      return validatePatch({
        blockId: targetKey,
        value: currentVal.replace(rep.from, rep.to),
        summary: `已把「${rep.from}」改为「${rep.to}」`
      });
    }
    if (targetKey === 'time' && /延长到/.test(cleanPrompt)) {
      const nextTime = currentVal.includes('–') || currentVal.includes('-')
        ? currentVal.replace(/[–-].*$/, `– ${rep.to.replace(/^下午/, '')}`)
        : `${currentVal} – ${rep.to.replace(/^下午/, '')}`;
      return validatePatch({
        blockId: 'time',
        value: nextTime,
        summary: `已延长结束时间至 ${rep.to}`
      });
    }
    return validatePatch({
      blockId: targetKey,
      value: rep.to,
      summary: `已将${label}改为「${rep.to}」`
    });
  }

  if (/删掉|去掉|不要/.test(cleanPrompt) && selectedText && currentVal.includes(selectedText)) {
    const updated = currentVal.replace(selectedText, '').replace(/\s+/g, ' ').trim();
    if (updated) {
      return validatePatch({
        blockId: targetKey,
        value: updated,
        summary: `已删掉「${selectedText}」`
      });
    }
  }

  if (/亲切|热情|温暖/.test(cleanPrompt)) {
    const rewrites = {
      title: '欢迎来坐坐！海湾邻里温暖茶话会',
      subtitle: '叫上老朋友、带上家人和毛孩子，一起来喝杯热茶聊聊天',
      rsvp: '点一下「我会去」，或者微信群里打个招呼，我们留好位置等您！',
      intro: '诚挚邀请每一位老邻居和新朋友！我们准备了温热花茶、软糯绿豆糕和靠背椅子，不用带礼物，人来聊聊天就最开心。'
    };
    return validatePatch({
      blockId: targetKey,
      value: rewrites[targetKey] || `${currentVal}，期待您的到来！`,
      summary: `已把${label}改得更亲切热情`
    });
  }

  if (/简短|精简|短一点|好读/.test(cleanPrompt)) {
    const shortMap = {
      title: '海湾邻里茶话会',
      subtitle: '吹海风、喝热茶、聊家常',
      intro: '欢迎邻里来喝热茶、吃点心、聊家常，有座椅，随时来坐！'
    };
    return validatePatch({
      blockId: targetKey,
      value: shortMap[targetKey] || currentVal.slice(0, 28),
      summary: `已把${label}改得更简短好读`
    });
  }

  if (/孙辈|小朋友|加一句|加上/.test(cleanPrompt)) {
    const extra = cleanPrompt.replace(/^(加一句|加上|增加)[:：\s]*/, '');
    const addition = /停车/.test(extra)
      ? '（北门可免费停车）'
      : /孙辈|小朋友/.test(extra)
        ? ' 也非常欢迎带上小朋友和孙辈一起来草坪玩耍！'
        : ` ${extra}`;
    return validatePatch({
      blockId: targetKey,
      value: `${currentVal}${addition}`,
      summary: `已为${label}补充新内容`
    });
  }

  if (selectedText && currentVal.includes(selectedText)) {
    return validatePatch({
      blockId: targetKey,
      value: currentVal.replace(selectedText, cleanPrompt),
      summary: `已将「${selectedText}」更新为「${cleanPrompt}」`
    });
  }

  return validatePatch({
    blockId: targetKey,
    value: currentVal ? `${currentVal}（${cleanPrompt}）` : cleanPrompt,
    summary: `已更新${label}：「${cleanPrompt}」`
  });
}

function buildSystemPrompt() {
  return [
    'You are an inline Living Page editor helping all-ages and non-technical users update a community invitation webpage with minimal cognitive load.',
    'Return ONLY a single valid JSON object (no markdown fences, no commentary) matching one of these schemas:',
    '1. Text block ("title" | "subtitle" | "time" | "location" | "intro" | "rsvp"):',
    '   { "blockId": "<id>", "value": "<updated full text>", "summary": "<concise plain Chinese summary>" }',
    '2. Tips list ("tips"):',
    '   { "blockId": "tips", "value": ["<tip 1>", "<tip 2>"], "summary": "<concise plain Chinese summary>" }',
    '3. Style ("style"):',
    '   { "blockId": "style", "bigFont": true/false (optional), "theme": "warm" | "sea" (optional), "summary": "<concise plain Chinese summary>" }',
    'Keep edits warm, clear, natural, and strictly scoped to the targeted block.'
  ].join('\n');
}

function buildUserPrompt({ state, targetBlockId, selectedText, mode, instruction }) {
  return JSON.stringify({
    mode: mode || 'block',
    targetBlockId: targetBlockId || null,
    selectedText: selectedText || '',
    instruction,
    currentPageState: {
      title: state?.title || '',
      subtitle: state?.subtitle || '',
      time: state?.time || '',
      location: state?.location || '',
      intro: state?.intro || '',
      tips: Array.isArray(state?.tips) ? state.tips : [],
      rsvp: state?.rsvp || '',
      theme: state?.theme || 'warm',
      bigFont: Boolean(state?.bigFont)
    }
  });
}

export async function callProviderForPatch({
  provider,
  model,
  apiKey,
  baseUrl,
  payload,
  fetchImpl = fetch
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(payload);

  try {
    let rawText = '';

    if (provider === 'claude') {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model,
          max_tokens: 450,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }]
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
      const json = await res.json();
      rawText = json?.content?.[0]?.text || '';
    } else if (provider === 'openai') {
      const res = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const json = await res.json();
      rawText = json?.choices?.[0]?.message?.content || '';
    } else if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = await res.json();
      rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else {
      throw new Error(`Unsupported provider: ${provider}`);
    }

    return extractJsonObject(rawText);
  } finally {
    clearTimeout(timeout);
  }
}

export async function editLivingPageWithAI({
  state,
  targetBlockId,
  selectedText,
  mode,
  instruction,
  env = process.env,
  fetchImpl = fetch
}) {
  const cfg = detectConfiguredProvider(env);

  if (cfg.provider !== 'local') {
    try {
      const rawPatch = await callProviderForPatch({
        ...cfg,
        payload: { state, targetBlockId, selectedText, mode, instruction },
        fetchImpl
      });
      const valid = validatePatch(rawPatch);
      if (valid) {
        return {
          ok: true,
          engine: cfg.provider,
          model: cfg.model,
          patch: valid,
          fallbackReason: null
        };
      }
      const fallbackPatch = applyLocalIntentPatch({ state, targetBlockId, selectedText, instruction });
      return {
        ok: true,
        engine: 'local-fallback',
        model: 'deterministic-rules',
        patch: fallbackPatch,
        fallbackReason: 'invalid_ai_patch'
      };
    } catch (err) {
      const fallbackPatch = applyLocalIntentPatch({ state, targetBlockId, selectedText, instruction });
      return {
        ok: true,
        engine: 'local-fallback',
        model: 'deterministic-rules',
        patch: fallbackPatch,
        fallbackReason: err?.message || 'provider_error'
      };
    }
  }

  const patch = applyLocalIntentPatch({ state, targetBlockId, selectedText, instruction });
  return {
    ok: true,
    engine: 'local-fallback',
    model: 'deterministic-rules',
    patch,
    fallbackReason: 'no_api_key_configured'
  };
}
