import { suiteDeContrato } from '../contrato.ts';
import { ProvedorFake } from './fake.ts';

suiteDeContrato('fake', {
  criar: () => new ProvedorFake({ atrasoMs: { lento: 50 } }),
  modelo: 'contrato',
  modeloLento: 'lento',
});
