// The connection guide of every platform. Button and field names stay in
// English, as each portal shows them, so they can be found by eye.

import { html } from '../vendor/preact-htm.js';
import { Copy, Note } from './ui.js';

const Ext = ({ href, children }) => html`<a href=${href} target="_blank" rel="noopener noreferrer">${children}</a>`;
const B = ({ children }) => html`<b>${children}</b>`;
const List = ({ items }) => html`<ul class="dots">${items.map((x) => html`<li>${x}</li>`)}</ul>`;
const Steps = ({ items }) => html`<ol>${items.map((x) => html`<li>${x}</li>`)}</ol>`;

/** Which keys each app needs. The same Meta and Google keys serve several networks. */
export const APPS = {
  meta: { name: 'Meta', fields: [['id', 'App ID'], ['secret', 'App secret'], ['config', 'Configuration ID (προαιρετικό)', 'optional']] },
  x: { name: 'X', fields: [['id', 'Client ID'], ['secret', 'Client Secret']] },
  tiktok: { name: 'TikTok', fields: [['id', 'Client key'], ['secret', 'Client secret']] },
  linkedin: { name: 'LinkedIn', fields: [['id', 'Client ID'], ['secret', 'Primary Client Secret']] },
  linkedinorg: { name: 'LinkedIn για εταιρικές σελίδες', fields: [['id', 'Client ID'], ['secret', 'Primary Client Secret']] },
  google: { name: 'Google', fields: [['id', 'Client ID'], ['secret', 'Client secret']] },
  appstore: { name: 'App Store Connect', fields: [['issuer', 'Issuer ID'], ['key', 'Key ID'], ['p8', 'Αρχείο .p8', 'file']] },
};

const PLACE = (c) => html`<p>Στα πεδία που ζητάνε στοιχεία του ιστότοπου βάλε αυτά:</p>
  <div class="stack" style="gap:8px"><span class="label">Website URL</span><${Copy} text=${c.origin}/><span class="label">Privacy Policy URL</span><${Copy} text=${`${c.origin}/privacy`}/><span class="label">Terms of Service URL</span><${Copy} text=${`${c.origin}/terms`}/></div>`;

const metaSteps = [
  { id: 'app', title: 'Φτιάξε εφαρμογή στο Meta for Developers', body: (c) => html`<${Steps} items=${[
    html`Μπες στο <${Ext} href="https://developers.facebook.com/apps/">developers.facebook.com/apps<//> με το προφίλ που διαχειρίζεται τη σελίδα και πάτα <${B}>Create app<//>.`,
    html`Στα use cases διάλεξε <${B}>Manage everything on your Page<//> και <${B}>Manage messaging & content on Instagram<//>. Αν ζητήσει business portfolio, διάλεξε το δικό σου.`,
    html`Στο use case του Instagram, στην επιλογή <${B}>Customize<//>, διάλεξε <${B}>API setup with Facebook login<//>.`]}/>` },
  { id: 'perms', title: 'Άνοιξε τα δικαιώματα', body: () => html`<p>Σε κάθε use case πάτα <${B}>Customize<//> και πρόσθεσε με <${B}>Add<//> όσα λείπουν:</p>
    <${Copy} text="pages_show_list, pages_read_engagement, pages_read_user_content, pages_manage_posts, pages_manage_engagement, read_insights, business_management, instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_insights"/>
    <p class="muted">Για δικές σου σελίδες δεν χρειάζεται App Review. Αρκεί να έχεις ρόλο στην εφαρμογή, και τον έχεις αφού την έφτιαξες.</p>` },
  { id: 'redirect', title: 'Δήλωσε τη διεύθυνση επιστροφής', body: (c) => html`<p>Στο αριστερό μενού άνοιξε <${B}>Facebook Login for Business<//> και μετά <${B}>Settings<//>. Στο πεδίο <${B}>Valid OAuth Redirect URIs<//> βάλε:</p><${Copy} text=${c.redirect('meta')}/>
    <p class="muted">Σε κάποιες εφαρμογές το μενού γράφει μόνο Facebook Login.</p>` },
  { id: 'live', title: 'Κάνε την εφαρμογή Live', body: (c) => html`<p>Στο <${B}>App settings<//>, <${B}>Basic<//> συμπλήρωσε το Privacy Policy URL και αποθήκευσε. Μετά πάτα <${B}>Publish<//>, ή γύρνα το <${B}>App Mode<//> σε Live.</p><${Copy} text=${`${c.origin}/privacy`}/>
    <${Note} kind="warn">Όσο η εφαρμογή είναι σε Development, οι αναρτήσεις ανεβαίνουν αλλά τις βλέπεις μόνο εσύ.<//>` },
  { id: 'keys', title: 'Φέρε τα κλειδιά στο Orbit', keys: 'meta', body: () => html`<p>Είναι στο <${B}>App settings<//>, <${B}>Basic<//>. Για το App secret πάτα <${B}>Show<//>. Το Configuration ID άφησέ το κενό: χρειάζεται μόνο αν το παράθυρο του Facebook δεν ανοίγει.</p>` },
];
const metaConfig = ['Το παράθυρο γράφει ότι η εφαρμογή χρειάζεται κάποιο δικαίωμα (supported permission)', html`Στο <${B}>Facebook Login for Business<//> άνοιξε <${B}>Configurations<//> και φτιάξε ένα με <${B}>User access token<//>, τις σελίδες και τους λογαριασμούς Instagram, και τα δικαιώματα της λίστας πιο πάνω. Μετά βάλε το <${B}>Configuration ID<//> μαζί με τα κλειδιά.`];

const googleApp = (apis) => [
  { id: 'project', title: 'Φτιάξε project στο Google Cloud', body: () => html`<p>Άνοιξε το <${Ext} href="https://console.cloud.google.com/projectcreate">console.cloud.google.com<//>, δώσε όνομα και πάτα <${B}>Create<//>. Ένα project αρκεί για Analytics, Business Profile και Google Play.</p>` },
  { id: 'apis', title: 'Ενεργοποίησε τα API', body: () => html`<p>Άνοιξε κάθε σύνδεσμο, έλεγξε ότι πάνω γράφει το project σου και πάτα <${B}>Enable<//>.</p><ul class="dots">${apis.map(([id, name]) => html`<li><${Ext} href=${`https://console.cloud.google.com/apis/library/${id}`}>${name}<//></li>`)}</ul>` },
  { id: 'consent', title: 'Στήσε την οθόνη συγκατάθεσης', body: () => html`<${Steps} items=${[
    html`Άνοιξε το <${Ext} href="https://console.cloud.google.com/auth/overview">Google Auth Platform<//> και πάτα <${B}>Get started<//>. Βάλε όνομα και email, και στο Audience διάλεξε <${B}>External<//>.`,
    html`Στο <${B}>Audience<//> πάτα <${B}>Publish app<//>, ώστε να γράφει <${B}>In production<//>.`]}/>
    <${Note} kind="warn">Αν μείνει σε Testing, η Google κόβει τη σύνδεση κάθε 7 ημέρες.<//>` },
  { id: 'client', title: 'Φτιάξε τα κλειδιά', body: (c) => html`<p>Στο <${Ext} href="https://console.cloud.google.com/auth/clients">Clients<//> πάτα <${B}>Create client<//>, διάλεξε <${B}>Web application<//> και στο <${B}>Authorized redirect URIs<//> βάλε:</p><${Copy} text=${c.redirect('google')}/>` },
  { id: 'keys', title: 'Φέρε τα κλειδιά στο Orbit', keys: 'google', body: () => html`<p>Εμφανίζονται μόλις φτιάξεις το client. Το secret φαίνεται ολόκληρο μόνο εκείνη τη στιγμή.</p>` },
];
const googleConnect = (what) => html`<p>Διάλεξε τον λογαριασμό Google που έχει πρόσβαση ${what} και άφησε τικαρισμένα όλα τα δικαιώματα.</p>
  <p class="muted">Αν γράψει ότι η Google δεν έχει επαληθεύσει την εφαρμογή, είναι η δική σου: πάτα <${B}>Advanced<//> και μετά <${B}>Go to…<//>.</p>`;

export const GUIDES = {
  facebook: {
    app: 'meta', lead: 'Μια εφαρμογή Meta συνδέει και τη σελίδα σου στο Facebook και τον λογαριασμό σου στο Instagram.',
    needs: ['Σελίδα Facebook όπου έχεις πλήρη έλεγχο'],
    works: [['yes', 'Αναρτήσεις, φωτογραφίες, βίντεο, Reels'], ['yes', 'Σχόλια και απαντήσεις'], ['yes', 'Συστάσεις της σελίδας'], ['yes', 'Στατιστικά σελίδας και αναρτήσεων'], ['no', 'Προσωπικά προφίλ: το Facebook δεν τα ανοίγει σε εφαρμογές']],
    approval: null,
    steps: [...metaSteps, { id: 'connect', title: 'Σύνδεσε τη σελίδα', connect: ['facebook', 'Σύνδεση με Facebook'], body: () => html`<p>Στο παράθυρο του Facebook διάλεξε τις σελίδες που θέλεις και άφησε ανοιχτά όλα τα δικαιώματα. Αν κλείσεις κάποιο, η αντίστοιχη οθόνη μένει κενή.</p>` }],
    trouble: [['Γράφει URL Blocked', 'Η διεύθυνση επιστροφής στα Settings δεν είναι ακριβώς ίδια. Αντίγραψέ την ξανά από το βήμα 3.'], metaConfig, ['Δεν εμφανίζεται η σελίδα', 'Πάτα πάλι Σύνδεση και μετά Edit settings στο παράθυρο του Facebook, και διάλεξε τη σελίδα.'], ['Οι άλλοι δεν βλέπουν την ανάρτηση', 'Η εφαρμογή είναι ακόμη σε Development. Κάνε το βήμα 4.']],
  },
  instagram: {
    app: 'meta', lead: 'Το Instagram συνδέεται μέσα από την ίδια εφαρμογή Meta με το Facebook. Αν την έχεις ήδη στήσει, πήγαινε στο τελευταίο βήμα.',
    needs: ['Επαγγελματικός λογαριασμός: Business ή Creator', 'Σελίδα Facebook συνδεδεμένη με αυτόν'],
    works: [['yes', 'Εικόνες, carousel, Reels, stories'], ['yes', 'Σχόλια και απαντήσεις'], ['yes', 'Στατιστικά λογαριασμού και αναρτήσεων'], ['no', 'Προσωπικοί λογαριασμοί: το Instagram δεν τους ανοίγει σε εφαρμογές']],
    approval: null,
    steps: [{ id: 'pro', title: 'Κάνε τον λογαριασμό επαγγελματικό', body: () => html`<${Steps} items=${[
      html`Στην εφαρμογή του Instagram άνοιξε <${B}>Settings<//>, <${B}>Account type and tools<//> και πάτα <${B}>Switch to professional account<//>.`,
      html`Στη σελίδα σου στο Facebook άνοιξε <${B}>Settings<//>, <${B}>Linked accounts<//> και σύνδεσε το Instagram.`]}/>` }, ...metaSteps,
      { id: 'connect', title: 'Σύνδεσε τον λογαριασμό', connect: ['instagram', 'Σύνδεση με Instagram'], body: () => html`<p>Ανοίγει παράθυρο του Facebook. Διάλεξε και τη σελίδα και τον λογαριασμό Instagram, και άφησε ανοιχτά όλα τα δικαιώματα.</p>` }],
    trouble: [['Δεν εμφανίζεται ο λογαριασμός', 'Ή δεν είναι επαγγελματικός ή δεν είναι δεμένος με τη σελίδα. Κάνε ξανά το βήμα 1 και μετά Σύνδεση, Edit settings.'], ['Γράφει URL Blocked', 'Η διεύθυνση επιστροφής στα Settings δεν είναι ακριβώς ίδια με του βήματος 4.'], metaConfig],
  },
  x: {
    app: 'x', lead: 'Το X χρεώνει τη χρήση του API με μονάδες που αγοράζεις από πριν.',
    needs: ['Λογαριασμός X', 'Κάρτα για αγορά μονάδων'],
    works: [['yes', 'Αναρτήσεις με εικόνες ή βίντεο'], ['yes', 'Απαντήσεις και mentions'], ['yes', 'Αριθμοί κάθε ανάρτησης']],
    approval: null,
    cost: 'Πληρώνεις κάθε ανάρτηση και κάθε ανάγνωση. Οι αναρτήσεις με σύνδεσμο κοστίζουν αρκετά παραπάνω. Για να μη χρεώνεσαι χωρίς λόγο, το Orbit ξαναρωτά το X το πολύ μία φορά την ώρα, εκτός αν πατήσεις Ανανέωση.',
    steps: [
      { id: 'account', title: 'Άνοιξε λογαριασμό developer', body: () => html`<p>Μπες στο <${Ext} href="https://console.x.com/">console.x.com<//> με τον λογαριασμό που θες να συνδέσεις, αποδέξου τους όρους και αγόρασε μονάδες. Βάλε και όριο μηνιαίας δαπάνης.</p>` },
      { id: 'app', title: 'Φτιάξε εφαρμογή', body: (c) => html`<${Steps} items=${[html`Πάτα <${B}>Create app<//> και δώσε όνομα.`, html`Στο <${B}>User authentication settings<//> πάτα <${B}>Set up<//>.`, html`App permissions: <${B}>Read and write<//>.`, html`Type of App: <${B}>Web App, Automated App or Bot<//>.`]}/>
        <span class="label">Callback URI / Redirect URL</span><${Copy} text=${c.redirect('x')}/><span class="label">Website URL</span><${Copy} text=${c.origin}/>` },
      { id: 'keys', title: 'Φέρε τα κλειδιά στο Orbit', keys: 'x', body: () => html`<p>Χρειάζεσαι το <${B}>OAuth 2.0 Client ID<//> και το <${B}>Client Secret<//>, όχι το API Key. Εμφανίζονται μόλις αποθηκεύσεις το προηγούμενο βήμα.</p>` },
      { id: 'connect', title: 'Σύνδεσε τον λογαριασμό', connect: ['x', 'Σύνδεση με X'], body: () => html`<p>Έλεγξε ότι στο X είσαι μέσα με τον σωστό λογαριασμό και πάτα <${B}>Authorize app<//>.</p>` }],
    trouble: [['Γράφει Something went wrong', 'Η Callback URI δεν είναι ακριβώς ίδια με του βήματος 2.'], ['Δεν ανεβαίνει τίποτα', 'Δες αν έχουν τελειώσει οι μονάδες ή αν έφτασες το όριο δαπάνης στο console.x.com.']],
  },
  tiktok: {
    app: 'tiktok', lead: 'Το TikTok ελέγχει κάθε εφαρμογή πριν την αφήσει να δημοσιεύει δημόσια. Μέχρι τότε δουλεύεις με πρόχειρα.',
    needs: ['Λογαριασμός TikTok', 'Το Orbit ανεβασμένο στη δική σου διεύθυνση'],
    works: [['yes', 'Βίντεο ως πρόχειρο, που το δημοσιεύεις από το κινητό'], ['ask', 'Απευθείας δημόσια δημοσίευση'], ['yes', 'Αριθμοί λογαριασμού και βίντεο'], ['no', 'Σχόλια: το TikTok δεν τα δίνει σε εφαρμογές']],
    approval: 'Χρειάζεται App review για να συνδεθείς εκτός Sandbox, και ξεχωριστό audit για δημόσιες αναρτήσεις. Πριν το audit, η απευθείας δημοσίευση δουλεύει μόνο αν ο λογαριασμός είναι ιδιωτικός και η ανάρτηση είναι ορατή μόνο σε εσένα.',
    steps: [
      { id: 'app', title: 'Φτιάξε εφαρμογή στο TikTok for Developers', body: (c) => html`<p>Στο <${Ext} href="https://developers.tiktok.com/apps/">developers.tiktok.com/apps<//> πάτα <${B}>Connect an app<//>. Στις πλατφόρμες διάλεξε <${B}>Web<//>.</p>${PLACE(c)}` },
      { id: 'verify', title: 'Επαλήθευσε τη διεύθυνση', file: 'tiktok', body: (c) => html`<p>Στο <${B}>URL properties<//> διάλεξε <${B}>URL prefix<//>, βάλε τη διεύθυνση και κατέβασε το αρχείο υπογραφής. Φόρτωσέ το εδώ: το Orbit το δείχνει στο TikTok και πατάς <${B}>Verify<//>.</p><${Copy} text=${`${c.origin}/`}/>` },
      { id: 'products', title: 'Πρόσθεσε προϊόντα και δικαιώματα', body: (c) => html`<${Steps} items=${[html`Πρόσθεσε <${B}>Login Kit<//> και <${B}>Content Posting API<//>. Στο δεύτερο άνοιξε το <${B}>Direct Post<//>.`, 'Στα Scopes πρόσθεσε όσα γράφει από κάτω.', html`Στο Login Kit, στο <${B}>Redirect URI<//>, βάλε τη διεύθυνση επιστροφής.`]}/>
        <span class="label">Scopes</span><${Copy} text="user.info.basic, user.info.profile, user.info.stats, video.list, video.upload, video.publish"/><span class="label">Redirect URI</span><${Copy} text=${c.redirect('tiktok')}/>` },
      { id: 'sandbox', title: 'Ξεκίνα με Sandbox', body: () => html`<p>Δίπλα στο όνομα της εφαρμογής γύρνα στο <${B}>Sandbox<//>, φτιάξε ένα και στο <${B}>Target users<//> πρόσθεσε τον λογαριασμό σου. Έτσι συνδέεσαι αμέσως, χωρίς να περιμένεις έλεγχο. Το Sandbox έχει δικά του κλειδιά και θέλει ξανά τις ρυθμίσεις του βήματος 3.</p>` },
      { id: 'keys', title: 'Φέρε τα κλειδιά στο Orbit', keys: 'tiktok', body: () => html`<p>Client key και Client secret, από το Sandbox ή, μετά την έγκριση, από το Production.</p>` },
      { id: 'connect', title: 'Σύνδεσε τον λογαριασμό', connect: ['tiktok', 'Σύνδεση με TikTok'], body: () => html`<p>Στο παράθυρο του TikTok άφησε ανοιχτά όλα τα δικαιώματα.</p>` },
      { id: 'review', title: 'Ζήτα έγκριση για δημόσιες αναρτήσεις', body: () => html`<p>Στο Production πάτα <${B}>Submit for review<//> με ένα σύντομο βίντεο οθόνης από τη σύνδεση και τη σύνθεση. Αφού εγκριθεί, κάνε αίτηση για το audit του Content Posting API.</p>` }],
    trouble: [['Γράφει unaudited client', 'Δεν έχει γίνει το audit. Στείλε την ανάρτηση ως πρόχειρο, ή κάνε προσωρινά ιδιωτικό τον λογαριασμό.'], ['Δεν δέχεται φωτογραφίες', 'Τις διαβάζει από τη διεύθυνση του Orbit, άρα πρέπει να είναι επαληθευμένη (βήμα 2).']],
  },
  linkedin: {
    app: 'linkedin', lead: 'Το προσωπικό προφίλ συνδέεται αμέσως. Για εταιρική σελίδα το LinkedIn ζητά έγκριση.',
    needs: ['Προφίλ LinkedIn', 'Μια σελίδα LinkedIn για να δηλώσεις στην εφαρμογή'],
    works: [['yes', 'Αναρτήσεις στο προσωπικό προφίλ'], ['ask', 'Αναρτήσεις, σχόλια και στατιστικά εταιρικής σελίδας'], ['no', 'Σχόλια και στατιστικά προσωπικού προφίλ']],
    approval: 'Οι εταιρικές σελίδες περνούν από το Community Management API. Χρειάζεται δεύτερη εφαρμογή μόνο με αυτό το προϊόν, εταιρικό email και επαληθευμένη σελίδα.',
    cost: 'Η σύνδεση κρατά 60 ημέρες. Το Orbit σε ειδοποιεί πριν λήξει και την ανανεώνεις με ένα πάτημα.',
    steps: [
      { id: 'app', title: 'Φτιάξε εφαρμογή στο LinkedIn Developers', body: (c) => html`<p>Στο <${Ext} href="https://www.linkedin.com/developers/apps/new">linkedin.com/developers/apps<//> δώσε όνομα, διάλεξε τη σελίδα σου, βάλε λογότυπο και το Privacy policy URL:</p><${Copy} text=${`${c.origin}/privacy`}/>` },
      { id: 'products', title: 'Πρόσθεσε τα προϊόντα', body: () => html`<p>Στην καρτέλα <${B}>Products<//> πάτα <${B}>Request access<//> στα <${B}>Share on LinkedIn<//> και <${B}>Sign In with LinkedIn using OpenID Connect<//>. Εγκρίνονται αμέσως.</p>` },
      { id: 'redirect', title: 'Δήλωσε τη διεύθυνση επιστροφής', body: (c) => html`<p>Στην καρτέλα <${B}>Auth<//>, στο <${B}>Authorized redirect URLs for your app<//>:</p><${Copy} text=${c.redirect('linkedin')}/>` },
      { id: 'keys', title: 'Φέρε τα κλειδιά στο Orbit', keys: 'linkedin', body: () => html`<p>Είναι στην ίδια καρτέλα, στο <${B}>Application credentials<//>.</p>` },
      { id: 'connect', title: 'Σύνδεσε το προφίλ σου', connect: ['linkedin', 'Σύνδεση με LinkedIn'], body: () => null },
      { id: 'org', title: 'Για εταιρική σελίδα', optional: true, keys: 'linkedinorg', connect: ['linkedinorg', 'Σύνδεση εταιρικής σελίδας'], body: (c) => html`<${Steps} items=${[
        html`Φτιάξε δεύτερη εφαρμογή, χωρίς άλλο προϊόν, και ζήτησε <${B}>Community Management API<//>. Συμπλήρωσε τη φόρμα και περίμενε την απάντηση.`,
        html`Στην καρτέλα <${B}>Settings<//> πάτα <${B}>Verify<//>, για να επιβεβαιώσει ο διαχειριστής της σελίδας την εφαρμογή.`, 'Στην καρτέλα Auth βάλε αυτή τη διεύθυνση επιστροφής και φέρε εδώ τα κλειδιά της.']}/><${Copy} text=${c.redirect('linkedinorg')}/>` }],
    trouble: [['Γράφει unauthorized_scope_error', 'Λείπει κάποιο από τα δύο προϊόντα του βήματος 2.'], ['Γράφει redirect_uri does not match', 'Αντίγραψε ξανά τη διεύθυνση του βήματος 3, ολόκληρη.']],
  },
  gbp: {
    app: 'google', lead: 'Κριτικές, αναρτήσεις και στατιστικά από το προφίλ του καταστήματός σου στην Αναζήτηση και τους Χάρτες.',
    needs: ['Επαληθευμένο Business Profile, ενεργό τουλάχιστον 60 ημέρες', 'Ρόλος κατόχου ή διαχειριστή'],
    works: [['ask', 'Κριτικές και απαντήσεις'], ['ask', 'Αναρτήσεις με εικόνα και κουμπί'], ['ask', 'Εμφανίσεις, κλήσεις, οδηγίες, κλικ']],
    approval: 'Η Google ανοίγει τα API του Business Profile μόνο μετά από αίτηση. Μέχρι να εγκριθεί, το όριο είναι 0 κλήσεις και δεν έρχεται τίποτα.',
    steps: [googleApp([])[0],
      { id: 'request', title: 'Ζήτα πρόσβαση στα API', body: () => html`<p>Στείλε τη φόρμα <${Ext} href="https://support.google.com/business/contact/api_default">Application for Basic API Access<//>. Θα σου ζητήσει το <${B}>Project number<//>, που είναι στην αρχική του Google Cloud, και το email που διαχειρίζεται το προφίλ. Η απάντηση έρχεται με email.</p>` },
      ...googleApp([['mybusinessaccountmanagement.googleapis.com', 'My Business Account Management API'], ['mybusinessbusinessinformation.googleapis.com', 'My Business Business Information API'], ['businessprofileperformance.googleapis.com', 'Business Profile Performance API'], ['businessprofilereviews.googleapis.com', 'Business Profile Reviews API'], ['mybusiness.googleapis.com', 'Google My Business API, για αναρτήσεις']]).slice(1),
      { id: 'connect', title: 'Σύνδεσε το προφίλ', connect: ['gbp', 'Σύνδεση με Google Business'], body: () => googleConnect('στο Business Profile') }],
    trouble: [['Γράφει Quota exceeded', 'Η αίτηση του βήματος 2 δεν έχει εγκριθεί ακόμη για αυτό το project.'], ['Κάποιο API δεν εμφανίζεται στη βιβλιοθήκη', 'Ανοίγουν μετά την έγκριση. Έλεγξε ότι πάνω γράφει το project που δήλωσες στη φόρμα.'], ['Γράφει redirect_uri_mismatch', 'Η διεύθυνση επιστροφής στο Client δεν είναι ακριβώς ίδια.']],
  },
  ga4: {
    app: 'google', lead: 'Επισκέψεις, κανάλια και σελίδες του ιστότοπου ή της εφαρμογής σου, όπως τα δίνει το Google Analytics.',
    needs: ['Google Analytics 4, με ρόλο Viewer ή ανώτερο'],
    works: [['yes', 'Χρήστες, συνεδρίες, προβολές, βασικά συμβάντα'], ['yes', 'Κανάλια, πηγές, σελίδες, χώρες']],
    approval: null,
    steps: [...googleApp([['analyticsadmin.googleapis.com', 'Google Analytics Admin API'], ['analyticsdata.googleapis.com', 'Google Analytics Data API']]),
      { id: 'connect', title: 'Σύνδεσε το Analytics', connect: ['ga4', 'Σύνδεση με Google Analytics'], body: () => googleConnect('στο Analytics') }],
    trouble: [['Γράφει redirect_uri_mismatch', 'Η διεύθυνση επιστροφής στο Client δεν είναι ακριβώς ίδια.'], ['Κόβεται κάθε εβδομάδα', 'Η οθόνη συγκατάθεσης είναι ακόμη σε Testing. Κάνε Publish app και σύνδεσε ξανά.'], ['Γράφει ότι το API δεν έχει ενεργοποιηθεί', 'Ενεργοποίησέ το στο βήμα 2 και περίμενε λίγα λεπτά.']],
  },
  appstore: {
    app: 'appstore', lead: 'Διαβάζεις και απαντάς τις κριτικές της εφαρμογής σου στο App Store.',
    needs: ['Apple Developer Program', 'Ρόλος Account Holder ή Admin για να φτιάξεις κλειδί'],
    works: [['yes', 'Όλες οι κριτικές που έχουν κείμενο'], ['yes', 'Απάντηση, αλλαγή και διαγραφή απάντησης'], ['no', 'Βαθμολογίες χωρίς κείμενο: η Apple δεν τις δίνει μία μία']],
    approval: null,
    steps: [
      { id: 'key', title: 'Φτιάξε κλειδί στο App Store Connect', body: () => html`<${Steps} items=${[html`Άνοιξε το <${Ext} href="https://appstoreconnect.apple.com/access/integrations/api">Users and Access, Integrations<//> και μετά <${B}>App Store Connect API<//>. Την πρώτη φορά ο Account Holder πατά <${B}>Request Access<//>.`, html`Στα <${B}>Team Keys<//> πάτα το συν, δώσε όνομα και ρόλο <${B}>Admin<//>.`, html`Πάτα <${B}>Download<//>. Το αρχείο .p8 κατεβαίνει μόνο μία φορά.`]}/><p class="muted">Με ρόλο Customer Support η ανάγνωση δουλεύει, αλλά έχει αναφερθεί ότι οι απαντήσεις απορρίπτονται.</p>` },
      { id: 'keys', title: 'Φέρε το κλειδί στο Orbit', keys: 'appstore', body: () => html`<p>Το Issuer ID είναι πάνω από τη λίστα. Το Key ID είναι στη γραμμή του κλειδιού.</p>` },
      { id: 'connect', title: 'Διάλεξε εφαρμογές', connect: ['appstore', 'Φέρε τις εφαρμογές μου'], body: () => null }],
    trouble: [['Γράφει ότι το κλειδί δεν έγινε δεκτό', 'Έλεγξε ότι το Key ID ταιριάζει με το αρχείο .p8 και ότι το κλειδί δεν έχει ανακληθεί.']],
  },
  play: {
    app: 'google', lead: 'Διαβάζεις και απαντάς τις κριτικές της εφαρμογής σου στο Google Play.',
    needs: ['Λογαριασμός Google με δικαίωμα «Reply to reviews» στο Play Console'],
    works: [['yes', 'Κριτικές με κείμενο της τελευταίας εβδομάδας'], ['yes', 'Απάντηση έως 350 χαρακτήρες'], ['no', 'Παλιότερες κριτικές και μέσος όρος: η Google δεν τα δίνει από το API']],
    approval: null,
    steps: [...googleApp([['androidpublisher.googleapis.com', 'Google Play Android Developer API']]),
      { id: 'perm', title: 'Έλεγξε το δικαίωμα', body: () => html`<p>Στο <${Ext} href="https://play.google.com/console">Play Console<//>, στο <${B}>Users and permissions<//>, ο λογαριασμός που θα συνδέσεις πρέπει να έχει <${B}>View app information<//> και <${B}>Reply to reviews<//>. Ο κάτοχος τα έχει ήδη.</p>` },
      { id: 'connect', title: 'Σύνδεσε την εφαρμογή', connect: ['play', 'Σύνδεση με Google Play'], body: () => html`${googleConnect('στο Play Console')}<p>Μετά θα σου ζητήσω το όνομα πακέτου, όπως <code>com.example.app</code>. Είναι στη διεύθυνση της εφαρμογής στο Google Play, μετά το id=.</p>` }],
    trouble: [['Γράφει ότι δεν έχει δικαίωμα', 'Οι αλλαγές στο Users and permissions μπορεί να αργήσουν να ισχύσουν. Δοκίμασε ξανά αργότερα.'], ['Δεν έρχονται κριτικές', 'Η Google δίνει μόνο όσες γράφτηκαν ή άλλαξαν την τελευταία εβδομάδα και έχουν κείμενο.']],
  },
};
