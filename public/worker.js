importScripts('engine.js');
onmessage = e => { const {id, state, opts} = e.data; postMessage({id, res: Checkers.search(state, opts)}); };
