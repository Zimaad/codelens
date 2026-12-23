import { handle } from '../server/chat.js';

export default (request, response) => handle(request, response, process.env);
