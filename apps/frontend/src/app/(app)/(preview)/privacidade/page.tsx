import { Metadata } from 'next';
import { LegalDocument } from '@gitroom/frontend/components/legal/legal.document';

export const metadata: Metadata = {
  title: 'Post.aí Política de Privacidade',
  description: '',
};

export default function Page() {
  return (
    <LegalDocument title="Política de Privacidade">
      <h2>1. Quem responde pelos dados</h2>
      <p>
        Emerson Trindade Figueiredo, São Paulo/SP. Contato
        para assuntos de privacidade:{' '}
        <a href="mailto:emerson.impulsoia@gmail.com">
          emerson.impulsoia@gmail.com
        </a>
        .
      </p>
      <ul>
        <li>
          Para os dados da sua <strong>conta</strong>, somos o controlador:
          decidimos como são usados.
        </li>
        <li>
          Para o <strong>conteúdo e os canais</strong> que uma empresa coloca no
          serviço, atuamos como operador: tratamos os dados a pedido dela.
        </li>
      </ul>

      <h2>2. Que dados tratamos</h2>
      <ul>
        <li>
          Conta: nome, e-mail, senha (guardada como código irreversível), foto,
          fuso horário, organização e papel.
        </li>
        <li>
          Canais conectados: nome e foto do perfil, identificador na rede e
          chaves de acesso (tokens), obtidos com a sua autorização.
        </li>
        <li>Conteúdo: textos, imagens, vídeos, agendamentos e comentários.</li>
        <li>Resultados: situação das publicações, links e métricas.</li>
        <li>
          Registros técnicos: endereço IP, navegador, datas de acesso, erros e
          histórico de ações em publicações.
        </li>
      </ul>
      <p>
        Não pedimos a senha das redes sociais conectadas por autorização
        oficial. Alguns canais exigem uma senha de aplicativo ou chave que você
        mesmo informa.
      </p>

      <h2>3. Para que usamos, e com qual base legal (LGPD)</h2>
      <ul>
        <li>Criar a conta e prestar o serviço: execução do contrato.</li>
        <li>Avisos sobre a conta e as publicações: execução do contrato.</li>
        <li>
          Segurança, prevenção a fraude e correção de erros: interesse legítimo.
        </li>
        <li>Cumprir ordens e obrigações legais: obrigação legal.</li>
      </ul>

      <h2>4. Com quem compartilhamos</h2>
      <p>
        Não vendemos dados pessoais. Compartilhamos apenas o necessário com:
      </p>
      <ul>
        <li>
          Redes sociais conectadas, para publicar e consultar o que você pedir.
        </li>
        <li>Hostinger, que hospeda o servidor.</li>
        <li>Resend, para o envio de e-mails.</li>
        <li>Google, no login com Google.</li>
        <li>Google Drive, que guarda cópias de segurança criptografadas.</li>
        <li>Autoridades, quando a lei ou uma ordem judicial exigir.</li>
      </ul>

      <h2>5. Dados de Google e YouTube</h2>
      <p>
        O Post.aí usa os Serviços de API do YouTube. Ao conectar um canal, você
        também concorda com os{' '}
        <a href="https://www.youtube.com/t/terms">Termos do YouTube</a> e a{' '}
        <a href="https://policies.google.com/privacy">
          Política de Privacidade do Google
        </a>
        . Usamos os dados do canal para publicar seus vídeos, gerenciar o que
        você pedir e mostrar métricas.
      </p>
      <p>
        O uso das informações recebidas das APIs do Google segue a{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , inclusive os requisitos de uso limitado. Não usamos esses dados para
        publicidade, não os vendemos e não os usamos para treinar modelos de IA.
      </p>
      <p>
        Para retirar o acesso, desconecte o canal no app ou use as{' '}
        <a href="https://security.google.com/settings/security/permissions">
          configurações de segurança do Google
        </a>
        .
      </p>

      <h2>6. Transferência para outros países</h2>
      <p>
        Hostinger, Resend e Google podem tratar dados fora do Brasil. Nesses
        casos, a transferência segue o artigo 33 da LGPD.
      </p>

      <h2>7. Por quanto tempo guardamos</h2>
      <ul>
        <li>Conta e conteúdo: enquanto a conta existir.</li>
        <li>
          Depois da exclusão da conta: os dados de identificação são
          substituídos por códigos, as chaves das redes são descartadas e as
          publicações deixam de aparecer. Os arquivos de mídia são apagados em
          seguida, por um processo automático; um arquivo que outra conta ou
          organização ainda use é mantido.
        </li>
        <li>
          O texto das publicações e os registros de contas excluídas ficam fora
          de uso e são apagados em até 6 meses.
        </li>
        <li>Cópias de segurança: até 30 dias.</li>
      </ul>

      <h2>8. Seus direitos e exclusão de dados</h2>
      <p>
        Você pode pedir confirmação e acesso aos dados, correção, anonimização
        ou exclusão, portabilidade, informação sobre compartilhamento e retirada
        do consentimento (artigo 18 da LGPD). Escreva para{' '}
        <a href="mailto:emerson.impulsoia@gmail.com">
          emerson.impulsoia@gmail.com
        </a>
        . Também é possível excluir a conta pelo app. Se a resposta não
        resolver, você pode reclamar à{' '}
        <a href="https://www.gov.br/anpd">ANPD</a>.
      </p>
      <p>
        Para pedir a exclusão de dados recebidos de uma rede social (inclusive
        Facebook e Instagram), envie um e-mail para o endereço acima com o nome
        do canal. Confirmaremos quando concluirmos.
      </p>

      <h2>9. Cookies</h2>
      <p>
        Usamos um cookie essencial para manter você conectado, com validade de
        até um ano, e cookies técnicos para o funcionamento do app.
      </p>

      <h2>10. Segurança</h2>
      <p>
        Adotamos medidas técnicas e de acesso para proteger os dados. Nenhum
        sistema é totalmente imune. Se houver um incidente com risco relevante,
        avisaremos você e a ANPD, como manda a lei.
      </p>

      <h2>11. Menores e mudanças</h2>
      <p>
        O serviço não se destina a menores de 18 anos. Mudanças importantes
        nesta política serão avisadas por e-mail ou no app.
      </p>
    </LegalDocument>
  );
}
