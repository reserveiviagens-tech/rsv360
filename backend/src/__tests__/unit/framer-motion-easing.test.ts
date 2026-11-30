/**
 * Testes Unitários: Framer Motion Easing Canônico (Issue #35)
 * Validação de arrays cubic-bezier numéricos [number, number, number, number]
 * para substituição de strings de easing em todo o frontend
 */

import { describe, it, expect } from '@jest/globals';

// Importa os tokens de design do frontend
import { designTokens } from '../../../../apps/turismo/src/styles/design-tokens';
import { CUBIC_BEZIER_EASING } from '../../../../apps/turismo/src/hooks/useAnimations';

describe('Framer Motion Easing Canônico (Issue #35)', () => {
  describe('designTokens.animations.easing', () => {
    it('deve exportar todas as chaves de easing como arrays de 4 números', () => {
      const { easing } = designTokens.animations;
      const keys = ['ease', 'easeIn', 'easeOut', 'easeInOut', 'linear'] as const;

      keys.forEach((key) => {
        const val = easing[key];
        expect(Array.isArray(val)).toBe(true);
        expect(val).toHaveLength(4);
        val.forEach((num: number) => {
          expect(typeof num).toBe('number');
          expect(Number.isFinite(num)).toBe(true);
        });
      });
    });

    it('as coordenadas X dos pontos de controle (p0, p2) devem estar no intervalo [0, 1]', () => {
      const { easing } = designTokens.animations;
      Object.values(easing).forEach((bezier: readonly number[]) => {
        expect(bezier[0]).toBeGreaterThanOrEqual(0);
        expect(bezier[0]).toBeLessThanOrEqual(1);
        expect(bezier[2]).toBeGreaterThanOrEqual(0);
        expect(bezier[2]).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('CUBIC_BEZIER_EASING (useAnimations)', () => {
    it('deve conter as tuplas canônicas cubic-bezier', () => {
      expect(CUBIC_BEZIER_EASING.ease).toEqual([0.25, 0.1, 0.25, 1]);
      expect(CUBIC_BEZIER_EASING.easeIn).toEqual([0.42, 0, 1, 1]);
      expect(CUBIC_BEZIER_EASING.easeOut).toEqual([0, 0, 0.58, 1]);
      expect(CUBIC_BEZIER_EASING.easeInOut).toEqual([0.42, 0, 0.58, 1]);
      expect(CUBIC_BEZIER_EASING.linear).toEqual([0, 0, 1, 1]);
    });
  });
});
