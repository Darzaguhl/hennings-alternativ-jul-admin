// How mail gets in without anyone pasting it. The people who set it up are the ones with access to the mail system
// and to the server settings, so this is a guide, not a form.
const INCOMING = `concat('message_id=', uriComponent(triggerOutputs()?['body/internetMessageId']),
  '&from_email=', uriComponent(triggerOutputs()?['body/from']),
  '&subject=', uriComponent(triggerOutputs()?['body/subject']),
  '&body_html=', uriComponent(triggerOutputs()?['body/body']),
  '&received_at=', uriComponent(triggerOutputs()?['body/receivedDateTime']),
  '&mailbox=', uriComponent('post@alternativjul.no'))`

const SENT = `concat('message_id=', uriComponent(triggerOutputs()?['body/internetMessageId']),
  '&from_email=', uriComponent(triggerOutputs()?['body/from']),
  '&to_email=', uriComponent(triggerOutputs()?['body/toRecipients']),
  '&subject=', uriComponent(triggerOutputs()?['body/subject']),
  '&body_html=', uriComponent(triggerOutputs()?['body/body']),
  '&received_at=', uriComponent(triggerOutputs()?['body/receivedDateTime']),
  '&mailbox=', uriComponent('post@alternativjul.no'),
  '&direction=out')`

export default function ConnectMail() {
  const url = `${import.meta.env.VITE_API_BASE_URL}/api/crm/inbox/ingest/`
  const code = 'block mb-2 overflow-x-auto whitespace-pre rounded-lg bg-cream-100 px-3 py-2 text-xs text-ink-900'
  const heading = 'font-medium text-ink-900'
  return (
    <details className="mb-4 rounded-lg border border-cream-200 bg-white px-4 py-3 text-sm text-ink-900">
      <summary className="cursor-pointer font-medium">Få e-posten inn hit automatisk</summary>
      <div className="mt-3 flex flex-col gap-3 text-ink-600">
        <p>
          Hver postkasse trenger to flyter i Power Automate (Microsoft 365): én for det som kommer inn og én for det dere sender.
          Da ligger hele samtalen på giveren, og en henvendelse merkes ferdig når noen har svart.
        </p>
        <div>
          <p className={heading}>1. En hemmelig kode</p>
          <p>
            Lag en lang tilfeldig kode (for eksempel med <code>openssl rand -hex 32</code>) og legg den inn som innstillingen{' '}
            <code>DONOR_INBOX_INGEST_TOKEN</code> hos API-tjenesten. Uten den er innlegging av e-post slått av.
          </p>
        </div>
        <div>
          <p className={heading}>2. Utløser og handling</p>
          <p className="mb-1">
            For post@: «Når en ny e-post kommer til en delt postboks (V2)». For en persons egen postkasse: «Når en ny e-post
            kommer (V3)». Etter utløseren kommer handlingen «HTTP»:
          </p>
          <code className={code}>Metode: POST{'\n'}URL: {url}</code>
          <code className={code}>Authorization: Bearer &lt;koden fra steg 1&gt;{'\n'}Content-Type: application/x-www-form-urlencoded</code>
        </div>
        <div>
          <p className={heading}>3. Flyten for innkommende (mappen Innboks)</p>
          <p className="mb-1">
            Lim uttrykket inn som brødtekst, på fanen «Uttrykk». Bytt ut adressen på siste linje med postkassen flyten gjelder.
          </p>
          <code className={code}>{INCOMING}</code>
        </div>
        <div>
          <p className={heading}>4. Flyten for sendt (mappen Sendte elementer, valgt fra mappelisten)</p>
          <code className={code}>{SENT}</code>
          <p>
            Se på første kjøring at <code>to_email</code> er adresser. For post@ må Exchange-administratoren slå på at e-post
            sendt fra den delte postkassen lagres i postkassen; ellers havner den hos den som sendte.
          </p>
        </div>
        <div>
          <p className={heading}>Egne postkasser</p>
          <p>
            Bruk adressen personen logger inn her med. Da dukker «Mine» opp i filteret. Fra en egen postkasse tas bare e-post fra
            folk vi allerede kjenner (givere, hoteller, artister, frivillige og de vi har hatt e-post med), så privat post blir
            liggende. Kommer det et tilbud fra en ukjent dit, lim det inn med «+ Ny henvendelse»: videresending til post@ hoppes
            over.
          </p>
        </div>
        <p>
          Den samme e-posten legges bare inn én gang. E-post mellom egne adresser, automatiske svar og tomme meldinger hoppes over.
          Det som sendes går bare til vår egen server.
        </p>
      </div>
    </details>
  )
}
