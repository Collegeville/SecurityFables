#!/usr/bin/env node
// Is SecurityFables ready to publish? node tools/ready.js
// Ready means puzzles/bank.js (reviewed questions only) has a daily puzzle on or before today.
// The Publish workflow deploys only when this says ready, so the live site never shows drafts
// and never goes up empty. Writes ready=true or ready=false for GitHub Actions.
'use strict';
const { appendFileSync } = require('node:fs');
const Fables = require('../fables-core/fables.js');
const { loadBank, FILES } = require('./build-bank.js');

const today = Fables.today(new Date(), 'America/Chicago');
const bank = loadBank(FILES.bank.file, FILES.bank.variable);
const ready = (bank?.daily ?? []).some((d) => Fables.dayNumber(d.date) <= Fables.dayNumber(today));
console.log(ready
  ? `Ready: ${bank.daily.length} daily puzzles of reviewed questions.`
  : 'Not ready to publish: no reviewed daily puzzle yet. Review questions, set LAUNCH_DAY in tools/build-bank.js, and rebuild the bank.');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ready=${ready}\n`);
