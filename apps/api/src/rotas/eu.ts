import { Hono } from 'hono';
import { exigeLogin, type Usuario } from '../sessao.js';

export const eu = new Hono<{ Variables: { usuario: Usuario } }>();
eu.use('*', exigeLogin);

eu.get('/', (c) => c.json({ usuario: c.get('usuario') }));
