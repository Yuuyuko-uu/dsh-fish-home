import assert from 'node:assert/strict';
import {test} from 'node:test';
import {red, black, repetition} from '../lib/xiangqi-rules.mjs';

const redTurn = (board, check=false) => ({board, turn:red, check});
const blackTurn = (board, check=false) => ({board, turn:black, check});

test('three repeats require moves by both sides', () => {
  const incomplete = [redTurn('A'), redTurn('A', true), redTurn('A', true)];
  assert.equal(repetition(incomplete, 'A', red), null);
});

test('one side loses for perpetual check inside the repeated interval', () => {
  const history = [redTurn('A'), blackTurn('B', true), redTurn('A'), blackTurn('B', true), redTurn('A')];
  assert.deepEqual(repetition(history, 'A', red), {winner:black, detail:'长将判负'});
  history.push(blackTurn('C'));
  assert.deepEqual(repetition(history, 'A', red), {winner:black, detail:'长将判负'});
});

test('threefold repetition remains a draw when neither or both sides give perpetual check', () => {
  for (const check of [false,true]) {
    const history = [redTurn('A'), blackTurn('B',check), redTurn('A',check), blackTurn('B',check), redTurn('A',check)];
    assert.deepEqual(repetition(history, 'A', red), {winner:null, detail:'三次重复局面'});
  }
});
