import { Metadata } from 'next';
import Link from 'next/link';
import { LegalDocument } from '@gitroom/frontend/components/legal/legal.document';

export const metadata: Metadata = {
  title: 'Post.aí Termos de Uso',
  description: '',
};

export default function Page() {
  return (
    <LegalDocument title="Termos de Uso">
      <h2>1. Quem somos</h2>
      <p>
        O Post.aí é oferecido por Emerson Trindade Figueiredo, São Paulo/SP.
        Atendimento:{' '}
        <a href="mailto:emerson.impulsoia@gmail.com">
          emerson.impulsoia@gmail.com
        </a>
        .
      </p>

      <h2>2. O serviço</h2>
      <p>
        O Post.aí é um serviço online para criar, agendar e publicar conteúdo em
        redes sociais e canais de mensagem, com calendário, biblioteca de mídia,
        análises e trabalho em equipe.
      </p>
      <p>
        Ao criar uma conta, você declara que leu e aceita estes Termos e a{' '}
        <Link href="/privacidade">Política de Privacidade</Link>. Você precisa
        ter 18 anos ou mais e, se usar o serviço por uma empresa, poder para
        representá-la.
      </p>

      <h2>3. Sua conta</h2>
      <ul>
        <li>Informe dados verdadeiros e mantenha a senha em segredo.</li>
        <li>
          Você responde pelo que for feito com a sua conta, salvo falha nossa.
        </li>
        <li>
          Quem administra uma organização escolhe os membros e os papéis de cada
          um.
        </li>
        <li>Avise-nos se suspeitar de acesso indevido.</li>
      </ul>

      <h2>4. Redes sociais conectadas</h2>
      <p>
        Ao conectar um canal, você autoriza o Post.aí a agir nele para as
        funções que usar, como publicar e consultar métricas. Você precisa ter
        direito de administrar cada conta conectada.
      </p>
      <p>
        Cada rede tem seus próprios termos, e você deve cumpri-los. Ao usar o
        YouTube pelo Post.aí, você concorda com os{' '}
        <a href="https://www.youtube.com/t/terms">
          Termos de Serviço do YouTube
        </a>
        . Uma rede pode mudar regras, limitar ou encerrar o acesso, e um recurso
        pode parar de funcionar. Você pode desconectar um canal a qualquer
        momento.
      </p>

      <h2>5. Seu conteúdo</h2>
      <p>
        O conteúdo continua sendo seu. Você nos dá apenas a permissão necessária
        para armazenar, processar e publicar esse conteúdo onde você mandar.
        Você garante que tem os direitos sobre o que enviar.
      </p>
      <p>
        Posts agendados podem atrasar ou falhar, por exemplo quando a rede
        social está fora do ar ou recusa o conteúdo. Confira as publicações
        importantes.
      </p>

      <h2>6. Uso proibido</h2>
      <p>Não use o serviço para:</p>
      <ul>
        <li>praticar crime ou publicar conteúdo ilegal;</li>
        <li>violar direitos autorais, marcas, imagem ou privacidade;</li>
        <li>enviar spam, criar contas falsas ou manipular engajamento;</li>
        <li>enganar pessoas, se passar por outra pessoa ou espalhar fraude;</li>
        <li>atacar, sobrecarregar ou acessar partes sem permissão.</li>
      </ul>

      <h2>7. Preço</h2>
      <p>
        O Post.aí é gratuito no momento. Se houver planos pagos, preços e
        condições serão apresentados antes de qualquer cobrança.
      </p>

      <h2>8. Código-fonte e licença</h2>
      <p>
        O Post.aí é uma versão modificada do{' '}
        <a href="https://github.com/gitroomhq/postiz-app">Postiz</a>, um
        programa de código aberto sob a licença{' '}
        <a href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</a>. Você
        pode pedir o código-fonte da versão em uso, de graça, pelo e-mail de
        atendimento. Nada aqui limita os direitos que a licença dá sobre o
        código. A licença não dá direito de usar o nome ou o logotipo Post.aí.
      </p>

      <h2>9. Disponibilidade e suporte</h2>
      <p>
        Trabalhamos para manter o serviço no ar, mas pode haver interrupções. O
        suporte é feito por e-mail, com resposta em até 5 dias.
      </p>

      <h2>10. Suspensão e encerramento</h2>
      <p>
        Podemos suspender ou encerrar contas que descumpram estes Termos ou a
        lei, ou que coloquem o serviço em risco. Sempre que possível, avisaremos
        antes. Você pode encerrar a conta quando quiser. Publicações já feitas
        continuam nas redes sociais.
      </p>

      <h2>11. Responsabilidade</h2>
      <p>
        Respondemos pelos danos que causarmos, nos limites da lei. Não
        respondemos por decisões das redes sociais, por conteúdo publicado por
        você ou por falhas de terceiros fora do nosso controle. Nada nestes
        Termos reduz direitos garantidos ao consumidor.
      </p>

      <h2>12. Mudanças, lei e foro</h2>
      <p>
        Mudanças importantes serão avisadas por e-mail ou no app, com 15 dias de
        antecedência. Aplica-se a lei brasileira. Consumidores podem acionar o
        foro do próprio domicílio; para os demais, o foro é o de São Paulo/SP.
      </p>
    </LegalDocument>
  );
}
