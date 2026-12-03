import { describe, expect, it } from 'vitest';
import { authErrorText, newPasswordProblem } from './authText';

describe('contraseña nueva', () => {
  it('pide 8 caracteres y que las dos coincidan', () => {
    expect(newPasswordProblem('corta', 'corta')).toMatch(/8 caracteres/);
    expect(newPasswordProblem('bastante-larga', 'bastante-largo')).toMatch(/no coinciden/);
    expect(newPasswordProblem('bastante-larga', 'bastante-larga')).toBeNull();
  });
});

describe('errores de acceso', () => {
  it('sin contraseña o mal escrita, dice qué tocar', () => {
    expect(authErrorText({ code: 'invalid_credentials', status: 400 }, 'sign-in')).toMatch(/Crear o cambiar contraseña/);
  });

  it('distingue la falta de red, los demasiados intentos y la contraseña desactivada', () => {
    expect(authErrorText({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 'sign-in')).toMatch(/conexión/);
    expect(authErrorText({ status: 429 }, 'reset')).toMatch(/Demasiados intentos/);
    expect(authErrorText({ message: 'Email logins are disabled' }, 'sign-in')).toMatch(/no está activado/);
  });

  it('si no sabe qué es, habla de lo que se estaba haciendo', () => {
    expect(authErrorText(new Error('boom'), 'save')).toMatch(/guardar la contraseña/);
    expect(authErrorText(undefined, 'link')).toMatch(/enviar el enlace/);
  });
});
