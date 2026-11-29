// Unit tests for the «NovelAI через Naistera» request body (POST {endpoint}/api/generate).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseNaiInstruction, buildNaisteraNaiBody, naisteraNaiModel, naisteraAspect,
    NAI_MODEL_45, NAI_MODEL_V5, NAI_MODEL_V5_MEDIUM, NAI_MODEL_V5_CURATED,
} from '../nai-comics.js';

const STYLE = '1.2::artist:someone::, flat color';
const NEG = 'lowres, bad anatomy';
const base = { styleTags: STYLE, negative: NEG, width: 832, height: 1216, steps: 28, scale: 5, sampler: 'k_euler', cfgRescale: 0.2 };

test('model ids: Full models map one to one, Curated and V4 fall to the Full of their family', () => {
    assert.equal(naisteraNaiModel(NAI_MODEL_V5), 'novelai-v5');
    assert.equal(naisteraNaiModel(NAI_MODEL_45), 'novelai-v4.5');
    assert.equal(naisteraNaiModel(NAI_MODEL_V5_MEDIUM), 'novelai-v5-medium');
    assert.equal(naisteraNaiModel(NAI_MODEL_V5_CURATED), 'novelai-v5');
    assert.equal(naisteraNaiModel('nai-diffusion-4-5-curated'), 'novelai-v4.5');
    assert.equal(naisteraNaiModel('nai-diffusion-4-full'), 'novelai-v4.5');
    assert.equal(naisteraNaiModel(''), 'novelai-v5');
});

test('aspect ratio: the closest one Naistera knows', () => {
    assert.equal(naisteraAspect(832, 1216), '2:3');
    assert.equal(naisteraAspect(1216, 832), '3:2');
    assert.equal(naisteraAspect(1024, 1024), '1:1');
    assert.equal(naisteraAspect(1024, 1536), '2:3');
    assert.equal(naisteraAspect(1344, 768), '16:9');
    assert.equal(naisteraAspect(768, 1344), '9:16');
    assert.equal(naisteraAspect(0, 0), '1:1');
});

test('body: style first as plain tags, characters folded in, their uc in the negative, knobs passed', () => {
    const instr = parseNaiInstruction({
        base: '1boy, 1girl, cafe',
        characters: [{ prompt: 'boy, grey hair', uc: 'smile' }, { prompt: 'girl, blonde hair', uc: 'hat' }],
    });
    const body = buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_45 });
    assert.equal(body.model, 'novelai-v4.5');
    assert.ok(body.prompt.startsWith(STYLE), body.prompt);
    assert.ok(!/\[STYLE/i.test(body.prompt));
    assert.ok(body.prompt.indexOf('cafe') < body.prompt.indexOf('grey hair'));
    assert.ok(body.prompt.includes('blonde hair'));
    for (const t of ['lowres', 'smile', 'hat']) assert.ok(body.negative_prompt.includes(t), t);
    assert.equal(body.aspect_ratio, '2:3');
    assert.equal(body.steps, 28);
    assert.equal(body.scale, 5);
    assert.equal(body.sampler, 'k_euler');
    assert.equal(body.cfg_rescale, 0.2);
    for (const k of ['size', 'width', 'height', 'seed', 'n']) assert.equal(k in body, false, k);
});

test('steps are cut to the ceiling of the model; CFG stays inside 0–10', () => {
    const instr = parseNaiInstruction({ prompt: '1girl, solo' });
    assert.equal(buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_V5, steps: 28 }).steps, 23);
    assert.equal(buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_V5, steps: 20 }).steps, 20);
    assert.equal(buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_45, steps: 50 }).steps, 28);
    assert.equal(buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_V5, scale: 14 }).scale, 10);
});

test('Medium Effort: pinned 14 steps and sampler, no rescale, no negative', () => {
    const instr = parseNaiInstruction({ prompt: '1girl, solo' });
    const body = buildNaisteraNaiBody(instr, { ...base, model: NAI_MODEL_V5_MEDIUM });
    assert.equal(body.model, 'novelai-v5-medium');
    assert.equal(body.steps, 14);
    assert.equal(body.sampler, 'k_euler_ancestral');
    assert.equal('cfg_rescale' in body, false);
    assert.equal('negative_prompt' in body, false);
});

test('no style and no negative: plain prompt, the negative field is left out', () => {
    const instr = parseNaiInstruction({ prompt: '1girl, solo' });
    const body = buildNaisteraNaiBody(instr, { ...base, styleTags: '', negative: '', cfgRescale: 0, model: NAI_MODEL_V5, quality: false });
    assert.equal(body.prompt, '1girl, solo');
    assert.equal('negative_prompt' in body, false);
    assert.equal('cfg_rescale' in body, false);
});
