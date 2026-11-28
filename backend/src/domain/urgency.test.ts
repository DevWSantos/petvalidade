import { classifyExpirationUrgency }
from './urgency';

describe('RN02 — Semáforo Dinâmico de Validade', () => { it.each([ [-1,
'EXPIRED'], [0, 'CRITICAL'], [15, 'CRITICAL'], [30, 'CRITICAL'], [31,
'WARNING'], [90, 'WARNING'], [120, 'WARNING'], [121, 'SAFE'] ] as const)('para
%i dias restantes deve classificar como %s', (days, expected) => {
expect(classifyExpirationUrgency(days)).toBe(expected); }); }); 