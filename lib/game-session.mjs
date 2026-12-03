import { randomBytes, randomUUID } from 'node:crypto';
import { checkGameState, describeTurn, gameNames, gameToolDescription, isGame, legalMove } from './game-strategy.mjs';

const prefix = 'fish-home-game';
const allowed = new Set(['start','player','update','turn','applied','end','leave','takeover']);
const validRound = id => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id);
const description = text => typeof text === 'string' ? text.replace(/\s+/g,' ').trim().slice(0,250) : '';

export function createGameSession({ getAgent, getSession, registerTools, flush, emit, output }) {
  let active;
  const finished = new Map();
  const deferred = new Map();
  const tracked = new Map();
  // Routing lives here; the DSH transcript only needs the short action code.
  const sourceFor = id => tracked.get(id);
  function track(message, turn) {
    tracked.set(message.id,turn);
    if (tracked.size > 128) tracked.delete(tracked.keys().next().value);
    return message;
  }

  function passive(agent, message) {
    if (agent.status !== 'running') {
      agent.session.append('user/message', message, {surfaceOp:'append'});
      void flush(agent);
      return;
    }
    // Do not insert user messages between an assistant tool call and its result.
    const messages = deferred.get(agent) || [];
    if (messages.length >= 64) throw new Error('DSH 还在处理上一轮，请稍后重试。');
    messages.push(message);
    deferred.set(agent,messages);
  }

  function turnEnded(agent, gameSource) {
    const messages = deferred.get(agent);
    deferred.delete(agent);
    if (messages?.length) {
      for (const message of messages) agent.session.append('user/message', message, {surfaceOp:'append'});
      void flush(agent);
    }
    rejectRequest(agent,gameSource,'大肥鱼这一轮没有调用游戏工具出招。');
  }

  function pendingRequest(agent, source) {
    return active && active.agent === agent && active.round === source?.round && active.waiting?.step === source?.step ? active.waiting : null;
  }

  function rejectRequest(agent, source, reason) {
    pendingRequest(agent,source)?.reject(new Error(reason));
  }

  function availability(agent) {
    if (!agent || typeof agent.followup !== 'function' || typeof agent.session?.append !== 'function' || !agent.ctx?.tools?.register) {
      return '请在 DSH 打开已绑定的会话，并确认已加载支持陪玩的鱼鱼窝插件。';
    }
    const routes = [
      () => agent.model?.current?.(),
      () => agent.session.requestHeader?.()?.config,
      () => agent.options,
    ];
    const hasModel = routes.some(read => {
      try {
        const route = read();
        return typeof route?.provider === 'string' && route.provider.trim() &&
          typeof route.model === 'string' && route.model.trim();
      } catch { return false; }
    });
    if (!hasModel) return '读不到绑定会话的模型。请选好模型，并在该会话先发一条消息。';
    return '';
  }

  function close(game, reason, remember = true) {
    if (active === game) active = undefined;
    game.waiting?.reject(new Error(reason));
    game.receipt?.resolve(null);
    if (remember) {
      finished.set(game.round,{sid:game.sid,seq:game.seq,game:game.game});
      if (finished.size > 32) finished.delete(finished.keys().next().value);
    }
  }

  function tool(agent) {
    return {
      name:'fish_home_game', description:gameToolDescription,
      parameters:{type:'object', properties:{ticket:{type:'string'},move:{type:'string'}},
        required:['ticket','move'], additionalProperties:false},
      output,
      async execute(args={}, exec) {
        const game = active;
        const waiting = game?.waiting;
        const fail = 说 => ({ok:false,说});
        if (!game || game.sid !== getSession() || game.agent !== agent || getAgent(game.sid) !== agent || !waiting || waiting.ticket !== args.ticket || exec?.signal?.aborted || (exec?.agent && exec.agent !== agent)) {
          return fail('这一步已结束或还没轮到你。');
        }
        const move = typeof args.move === 'string' ? args.move.toLowerCase().trim().replace(/\s+/g,'').replace('，',',') : '';
        if (!legalMove(game.game,waiting.state,move)) {
          return fail(`这一步不合法，换个动作再试。${describeTurn(game.game,waiting.state,waiting.actor)}`);
        }
        let confirm;
        const applied = new Promise(resolve => { confirm = resolve; });
        game.receipt = {step:waiting.step, resolve:confirm};
        game.lastMove = {step:waiting.step, hand:waiting.hand, move, turn:waiting.turn};
        waiting.resolve(move);
        const timer = setTimeout(() => confirm(null),12000);
        timer.unref?.();
        try {
          const result = await applied;
          if (result === null) return fail('网页尚未确认动作，不要重复出招。');
          return {ok:true,说:result};
        } finally {
          clearTimeout(timer);
          if (game.receipt?.step === waiting.step) game.receipt = undefined;
        }
      },
    };
  }

  async function event(input, sid, signal) {
    if (!validRound(input?.round) || !isGame(input?.game) || !allowed.has(input?.kind) || !Number.isSafeInteger(input?.seq) || input.seq < 1) {
      throw Object.assign(new Error('对局事件格式不对。'),{status:400});
    }
    const {round, game:gameId, kind, seq} = input;
    const actor = description(input.actor).slice(0,40) || '对方';
    const note = description(input.note).replaceAll('{name}',()=>actor);
    const agent = getAgent(sid);
    if (sid !== getSession() || availability(agent)) throw new Error(availability(agent) || 'DSH 绑定会话已变更。');
    const old = finished.get(round);
    if (old?.sid === sid && old.game === gameId) {
      if (kind !== 'turn' && seq <= old.seq) return {ok:true};
      throw new Error('这局游戏已经结束。');
    }
    if (active && (active.sid !== sid || active.agent !== agent || Date.now()-active.at > 30*60000)) close(active,'上一局游戏已断开。');
    if (kind === 'start' && !active) {
      if (seq !== 1) throw new Error('缺少开局记录。');
      active = {round,game:gameId,sid,agent,at:Date.now(),seq:0};
    }
    const game = active;
    if (!game || game.round !== round || game.game !== gameId) throw new Error('对局已断开，或另一页正在陪玩。请结束旧对局后重开。');
    if (seq <= game.seq && kind !== 'turn') return {ok:true};
    if (kind === 'start' && seq !== 1) throw new Error('这局已经开始。');
    if (signal.aborted) throw signal.reason;
    game.at = Date.now();
    function message(text) {
      const heading = kind === 'start' ? `【鱼鱼窝·${gameNames[gameId]}】` : '';
      return {id:randomUUID(),role:'user',content:[{type:'text',text:heading+text}],source:{kind:prefix}};
    }
    if (kind === 'turn') {
      if (!Number.isSafeInteger(input.hand) || input.hand < 1) throw new Error('出招序号不对。');
      if (game.lastMove?.hand === input.hand) return {ok:true,step:game.lastMove.step,move:game.lastMove.move};
      if (seq <= game.seq || game.waiting || game.receipt) throw new Error('上一手还没完成，请稍后再试。');
      let state;
      try { state = checkGameState(gameId,input.state); } catch (error) { error.status=400; throw error; }
      if (!registerTools(agent)) throw new Error('游戏工具没有加载，请重开 DSH 会话。');
      const ticket = randomBytes(5).toString('base64url');
      const firstOrRetry = input.hand === 1 || game.lastAskedHand === input.hand || game.lastMove?.hand !== input.hand-1;
      game.lastAskedHand = input.hand;
      const needsBoard = ['gomoku','xiangqi'].includes(gameId) && (input.hand-1)%6===0;
      const context = firstOrRetry || needsBoard ? describeTurn(gameId,state,actor) : '';
      const turn = {round,step:seq,applied:false};
      const request = track(message(`轮到你 · 出招码 ${ticket}。${context}`),turn);
      let waiting;
      const move = new Promise((resolve,reject) => {
        const done = handler => value => {
          if (game.waiting !== waiting) return;
          game.waiting = undefined;
          signal.removeEventListener('abort',abort);
          handler(value);
        };
        const abort = () => waiting.reject(new Error('这一手已取消或等待超时。'));
        waiting = {step:seq,ticket,hand:input.hand,state,actor,turn,resolve:done(resolve),reject:done(reject)};
        game.waiting = waiting;
        signal.addEventListener('abort',abort,{once:true});
      });
      game.seq = seq;
      try { Promise.resolve(agent.followup(request)).catch(waiting.reject); } catch (error) { waiting.reject(error); }
      const action = await move;
      return {ok:true,step:seq,move:action};
    }
    if (kind === 'applied') {
      const receipt = game.receipt;
      if (game.lastMove?.step !== input.step || !note) throw new Error('这一步的网页回执已失效。');
      game.lastMove.turn.applied = true;
      if (receipt?.step === input.step) {
        game.receipt = undefined;
        receipt.resolve(note);
      } else passive(agent,message(note));
      game.seq = seq;
      if (input.finished === true) close(game,'这局游戏已经结束。');
      return {ok:true};
    }
    const text = {start:`${actor}和你开了一局。${note}`,
      player:`${actor}${note}`, update:note, end:`本局结束。${note}`,
      leave:`${actor}离开了对局。`, takeover:`${actor}同意这局余下的操作交给鱼鱼代打。`}[kind];
    if (kind === 'end' && input.react === true) {
      await agent.followup(track(message(text),{round,result:seq}));
    } else passive(agent,message(text));
    game.seq = seq;
    if (kind === 'end' || kind === 'leave') close(game,'这局游戏已经结束。');
    return {ok:true};
  }

  function reply(source, text) {
    if (source?.round && (source.applied || source.result) && text) emit('game.reply',{round:source.round,seq:source.step || source.result,text:text.slice(0,6000)});
  }

  function discard(agent) {
    if (active && (!agent || active.agent === agent)) close(active,'DSH 会话已关闭。');
    if (agent) deferred.delete(agent);
    else { deferred.clear(); tracked.clear(); }
  }

  return {availability,event,reply,tool,turnEnded,discard,pendingRequest,rejectRequest,sourceFor,prefix};
}
