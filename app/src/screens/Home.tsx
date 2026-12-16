import { useState, type CSSProperties, type FormEvent } from 'react';
import { NICKNAME_MAX, NICKNAME_MIN, NOME_DO_PERSONAGEM, PERSONAGENS, ROOM_CODE_LENGTH, type Personagem } from '@omi-bomba/protocol';
import { BotaoSom } from '../components/BotaoSom';
import { corDoNome, corDoPersonagem } from '../components/cores';
import { EscolhaDePersonagem } from '../components/EscolhaDePersonagem';
import { Icone } from '../components/Icone';
import { Marca } from '../components/Marca';
import { Retrato } from '../components/Retrato';
import { useMidia } from '../components/useMidia';
import type { Identidade } from '../net/sessao';

/**
 * A porta de entrada: quem você é, com que personagem, e para que sala vai.
 * Uma tela só — entre o link e a arena, o mínimo de toques.
 *
 * De um lado o herói (a marca e o personagem escolhido, grande); do outro o
 * formulário. No celular um embaixo do outro; em tela larga, lado a lado.
 */
export function Home({
  codigoDoConvite, identidade, ocupado, aoCriar, aoEntrar, aoAbrirRegras,
}: {
  codigoDoConvite: string | null;
  identidade: Identidade | null;
  ocupado: boolean;
  aoCriar: (i: Identidade) => void;
  aoEntrar: (codigo: string, i: Identidade) => void;
  aoAbrirRegras: () => void;
}) {
  const [nickname, setNickname] = useState(identidade?.nickname ?? '');
  const [personagem, setPersonagem] = useState<Personagem>(
    identidade && (PERSONAGENS as readonly string[]).includes(identidade.personagem)
      ? identidade.personagem
      : PERSONAGENS[Math.floor(Math.random() * PERSONAGENS.length)]!,
  );
  const [codigo, setCodigo] = useState(codigoDoConvite ?? '');

  // O retrato é canvas: o tamanho precisa ser número. Poucos degraus bastam
  // (as consultas repetem as de `.home` em `telas.css`: mudou lá, mude aqui).
  const largo = useMidia('(min-width: 900px) and (min-height: 620px)');
  const medio = useMidia('(min-width: 600px) and (min-height: 700px)');
  const baixo = useMidia('(max-height: 700px)');
  const enorme = useMidia('(min-width: 1600px) and (min-height: 900px)');
  const tamanhoDoHeroi = enorme ? 296 : largo ? 232 : medio ? 184 : baixo ? 104 : 136;

  const apelidoOk = nickname.trim().length >= NICKNAME_MIN && nickname.trim().length <= NICKNAME_MAX;
  const codigoOk = codigo.length === ROOM_CODE_LENGTH;
  const eu: Identidade = { nickname: nickname.trim(), personagem };
  const podeAgir = apelidoOk && !ocupado;

  // `Enter` no apelido faz a ação principal: com o teclado virtual aberto o
  // botão pode estar fora da vista, e a tecla "ir" do teclado resolve.
  const aoSubmeter = (e: FormEvent) => {
    e.preventDefault();
    if (!podeAgir) return;
    if (codigoDoConvite) aoEntrar(codigoDoConvite, eu);
    else aoCriar(eu);
  };

  return (
    <main className="home tela">
      <div className="home-topo icones">
        <button type="button" className="texto" onClick={aoAbrirRegras}>
          <Icone nome="ajuda" />
          Como se joga
        </button>
        <BotaoSom />
      </div>

      <section className="heroi" style={{ '--cor': corDoPersonagem(personagem) } as CSSProperties}>
        <div className="heroi-texto">
          <h1><Marca /></h1>
          <p className="heroi-chamada">Bombas, caixas e amigos · até 5 na arena</p>
        </div>
        <div className="palco">
          {/* `key`: trocar de personagem remonta o boneco, e a montagem tem animação. */}
          <div key={personagem} className="palco-boneco">
            <Retrato personagem={personagem} tamanho={tamanhoDoHeroi} animado />
          </div>
          <span className="palco-nome" style={{ color: corDoNome(personagem) }}>{NOME_DO_PERSONAGEM[personagem]}</span>
        </div>
        <ul className="heroi-pontos">
          <li><Icone nome="link" tamanho={18} />Chame os amigos pelo link</li>
          <li><Icone nome="robo" tamanho={18} />Bots completam a arena</li>
          <li><Icone nome="check" tamanho={18} />Sem conta, sem instalar</li>
        </ul>
      </section>

      <form className="entrada" onSubmit={aoSubmeter} noValidate>
        {codigoDoConvite && (
          <div className="convite-chegada">
            <span className="rotulo">você foi chamado para a sala</span>
            <CodigoEmTeclas codigo={codigoDoConvite} />
          </div>
        )}

        <div className="campo">
          <label className="rotulo" htmlFor="apelido">quem é você na arena</label>
          <input
            id="apelido"
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, NICKNAME_MAX))}
            placeholder="Seu apelido"
            aria-label="Seu apelido"
            aria-describedby={!apelidoOk && nickname.length > 0 ? 'apelido-dica' : undefined}
            autoComplete="nickname"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={NICKNAME_MAX}
          />
          {!apelidoOk && nickname.length > 0 && (
            <span id="apelido-dica" className="campo-dica campo-dica--aviso">
              O apelido precisa ter de {NICKNAME_MIN} a {NICKNAME_MAX} letras.
            </span>
          )}
        </div>

        <div className="campo">
          <span className="rotulo">seu personagem</span>
          <EscolhaDePersonagem atual={personagem} aoEscolher={setPersonagem} tamanho={enorme ? 60 : 48} />
        </div>

        {codigoDoConvite ? (
          <div className="pilha">
            <button type="submit" className="grande bloco" disabled={!podeAgir} aria-busy={ocupado || undefined}>
              Entrar na sala
            </button>
            <button type="button" className="fantasma bloco" disabled={!podeAgir} onClick={() => aoCriar(eu)}>
              Criar outra sala
            </button>
          </div>
        ) : (
          <>
            <button type="submit" className="grande bloco" disabled={!podeAgir} aria-busy={ocupado || undefined}>
              Criar sala
            </button>
            <div className="divisor">ou entre com o código</div>
            <div className="linha entrada-codigo">
              <input
                className="codigo"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  if (podeAgir && codigoOk) aoEntrar(codigo, eu);
                }}
                placeholder="ABCDE"
                aria-label="Código da sala"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
              />
              <button
                type="button"
                className={codigoOk && podeAgir ? 'frio' : 'fantasma'}
                disabled={!podeAgir || !codigoOk}
                onClick={() => aoEntrar(codigo, eu)}
              >
                Entrar
              </button>
            </div>
          </>
        )}
        {!apelidoOk && nickname.length === 0 && (
          <p className="campo-dica centro">Escolha um apelido para começar.</p>
        )}
      </form>
    </main>
  );
}

/** O código da sala letra a letra, cada uma na sua tecla de brinquedo. */
export function CodigoEmTeclas({ codigo }: { codigo: string }) {
  return (
    <span className="codigo-teclas" role="img" aria-label={`Sala ${codigo.split('').join(' ')}`}>
      {codigo.split('').map((letra, i) => <span key={i} className="tecla" aria-hidden>{letra}</span>)}
    </span>
  );
}
