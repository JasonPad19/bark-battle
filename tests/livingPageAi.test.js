import { describe, expect, it, vi } from 'vitest';
import {
  MemberSessionStore,
  applyLocalIntentPatch,
  detectConfiguredProvider,
  editLivingPageWithAI,
  extractJsonObject,
  validatePatch
} from '../server/livingPageAi.js';

const BASE_STATE = {
  title: '周末海湾邻里茶话会',
  subtitle: '带上家人和毛孩子，一起吹海风、喝热茶、聊家常',
  time: '本周六 下午 2:00 – 4:30',
  location: '海湾社区公园 · 东侧阳光草坪凉亭',
  intro: '老邻居、新朋友都欢迎！现场准备了现泡花茶、手工绿豆糕和舒适折叠椅。',
  tips: ['建议穿舒服的平底鞋', '欢迎带上自家小狗'],
  rsvp: '点一下告诉大家你会来',
  theme: 'warm',
  bigFont: false
};

describe('Living Page Gemini-First AI & Member Gateway', () => {
  it('prioritizes Gemini (GEMINI_API_KEY / GOOGLE_API_KEY) ahead of Claude and OpenAI', () => {
    expect(detectConfiguredProvider({}).provider).toBe('local');
    expect(detectConfiguredProvider({ OPENAI_API_KEY: 'oa_k' }).provider).toBe('openai');
    expect(
      detectConfiguredProvider({
        OPENAI_API_KEY: 'oa_k',
        ANTHROPIC_API_KEY: 'cl_k'
      }).provider
    ).toBe('claude');
    expect(
      detectConfiguredProvider({
        OPENAI_API_KEY: 'oa_k',
        ANTHROPIC_API_KEY: 'cl_k',
        GEMINI_API_KEY: 'gem_k'
      }).provider
    ).toBe('gemini');
    expect(
      detectConfiguredProvider({
        ANTHROPIC_API_KEY: 'cl_k',
        GOOGLE_API_KEY: 'google_k'
      }).provider
    ).toBe('gemini');
  });

  it('tracks MemberSessionStore tiers and enforces monthly quota for free tier', () => {
    const store = new MemberSessionStore();
    const initial = store.getOrCreate('sess_1');
    expect(initial.tier).toBe('pro');
    expect(initial.monthlyLimit).toBeNull();
    expect(initial.remainingEdits).toBeNull();

    // Pro allows unlimited edits
    expect(store.consumeEdit('sess_1').allowed).toBe(true);
    expect(store.getOrCreate('sess_1').usedEdits).toBe(1);

    // Switch fresh session to free (20/mo) and exhaust quota
    const free = store.setTier('sess_free', 'free');
    expect(free.tier).toBe('free');
    expect(free.monthlyLimit).toBe(20);
    expect(free.remainingEdits).toBe(20);

    for (let i = 0; i < 20; i++) {
      expect(store.consumeEdit('sess_free').allowed).toBe(true);
    }
    const blocked = store.consumeEdit('sess_free');
    expect(blocked.allowed).toBe(false);
    expect(blocked.member.remainingEdits).toBe(0);

    // Upgrade back to pro unblocks immediately
    const upgraded = store.setTier('sess_free', 'pro');
    expect(upgraded.tier).toBe('pro');
    expect(store.consumeEdit('sess_free').allowed).toBe(true);
  });

  it('extracts JSON from fenced output and validates patch schemas strictly', () => {
    const parsed = extractJsonObject('```json\n{"blockId":"time","value":"周日下午3点","summary":"改时间"}\n```');
    expect(validatePatch(parsed)).toEqual({
      blockId: 'time',
      value: '周日下午3点',
      summary: '改时间'
    });

    expect(validatePatch({ blockId: 'tips', value: ['一条', '二条'], summary: '更新提醒' })).toEqual({
      blockId: 'tips',
      value: ['一条', '二条'],
      summary: '更新提醒'
    });
    expect(validatePatch({ blockId: 'style', bigFont: true, theme: 'sea', summary: '换风格' })).toEqual({
      blockId: 'style',
      bigFont: true,
      theme: 'sea',
      summary: '换风格'
    });

    expect(validatePatch({ blockId: 'evil_script', value: 'x', summary: 'bad' })).toBeNull();
    expect(validatePatch({ blockId: 'time', value: '   ', summary: 'empty' })).toBeNull();
    expect(validatePatch({ blockId: 'tips', value: [], summary: 'empty tips' })).toBeNull();
    expect(validatePatch({ blockId: 'style', summary: 'missing style fields' })).toBeNull();
  });

  it('handles local intent fallback accurately including location vs time, highlight replace, tips, and style', () => {
    const locPatch = applyLocalIntentPatch({
      state: BASE_STATE,
      instruction: '把地点改成海湾阳光活动室'
    });
    expect(locPatch.blockId).toBe('location');
    expect(locPatch.value).toBe('海湾阳光活动室');

    const timePatch = applyLocalIntentPatch({
      state: BASE_STATE,
      targetBlockId: 'time',
      instruction: '改成周日下午4点'
    });
    expect(timePatch.blockId).toBe('time');
    expect(timePatch.value).toBe('周日下午4点');

    const highlightPatch = applyLocalIntentPatch({
      state: BASE_STATE,
      targetBlockId: 'intro',
      selectedText: '现泡花茶',
      instruction: '改成无糖荞麦茶'
    });
    expect(highlightPatch.blockId).toBe('intro');
    expect(highlightPatch.value).toContain('无糖荞麦茶');
    expect(highlightPatch.value).not.toContain('现泡花茶');

    const tipAdd = applyLocalIntentPatch({
      state: BASE_STATE,
      targetBlockId: 'tips',
      instruction: '加一条：免费提供热水'
    });
    expect(tipAdd.blockId).toBe('tips');
    expect(tipAdd.value).toHaveLength(3);
    expect(tipAdd.value[2]).toContain('免费提供热水');

    const tipDel = applyLocalIntentPatch({
      state: BASE_STATE,
      targetBlockId: 'tips',
      selectedText: '小狗',
      instruction: '删掉这一条'
    });
    expect(tipDel.value).toHaveLength(1);

    const stylePatch = applyLocalIntentPatch({
      state: BASE_STATE,
      instruction: '帮我字大一点'
    });
    expect(stylePatch).toMatchObject({ blockId: 'style', bigFont: true });
  });

  it('calls Gemini API when GEMINI_API_KEY is configured', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    blockId: 'intro',
                    value: '非常欢迎老朋友和新邻居一起来喝杯热茶！',
                    summary: 'Gemini 已改写得更亲切'
                  })
                }
              ]
            }
          }
        ]
      })
    }));

    const res = await editLivingPageWithAI({
      state: BASE_STATE,
      targetBlockId: 'intro',
      instruction: '写得更亲切一点',
      env: { GEMINI_API_KEY: 'test_gem_key' },
      fetchImpl: mockFetch
    });

    expect(mockFetch.mock.calls[0][0]).toContain('generateContent');
    expect(res.engine).toBe('gemini');
    expect(res.patch.blockId).toBe('intro');
  });

  it('calls Claude API when ANTHROPIC_API_KEY is configured and no Gemini key is present', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        content: [
          {
            text: JSON.stringify({
              blockId: 'time',
              value: '本周日下午 3:00 – 5:00',
              summary: 'Claude 已将时间改为本周日下午3点到5点'
            })
          }
        ]
      })
    }));

    const res = await editLivingPageWithAI({
      state: BASE_STATE,
      targetBlockId: 'time',
      instruction: '改到周日下午3点到5点',
      env: { ANTHROPIC_API_KEY: 'test_claude_key' },
      fetchImpl: mockFetch
    });

    expect(mockFetch.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/messages');
    expect(res.engine).toBe('claude');
    expect(res.fallbackReason).toBeNull();
    expect(res.patch.value).toBe('本周日下午 3:00 – 5:00');
  });

  it('gracefully falls back to local deterministic rules on provider HTTP failure', async () => {
    const mockFetch = vi.fn(async () => ({ ok: false, status: 500 }));
    const res = await editLivingPageWithAI({
      state: BASE_STATE,
      targetBlockId: 'time',
      instruction: '改成周日下午4点',
      env: { GEMINI_API_KEY: 'test_gem_key' },
      fetchImpl: mockFetch
    });

    expect(res.ok).toBe(true);
    expect(res.engine).toBe('local-fallback');
    expect(res.fallbackReason).toContain('500');
    expect(res.patch.value).toBe('周日下午4点');
  });
});
