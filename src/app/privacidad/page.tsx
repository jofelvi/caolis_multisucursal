import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Politica de Privacidad | Caolis POS',
  description:
    'Politica de privacidad de Caolis POS para el manejo de datos personales y comunicaciones via WhatsApp Business API.',
  robots: { index: true, follow: true },
};

const BUSINESS = {
  name: 'Caolis POS',
  legalName: 'Caolis POS, C.A.',
  rif: 'J-41538123-0',
  addressLine: 'Urbanizacion Base Aragua, Maracay, Estado Aragua, Venezuela',
  email: 'contacto@caolis.odincodex.com',
  phone: '+58 412-000-0000',
  website: 'https://app.caolis.odincodex.com',
  lastUpdate: '21 de abril de 2026',
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="text-xl font-bold text-gray-800 mb-3">{title}</h2>
      <div className="text-gray-700 leading-relaxed space-y-3 text-[15px]">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <article className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-10">
        <header className="mb-8 pb-6 border-b border-gray-200">
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">
            Politica de Privacidad
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Ultima actualizacion: {BUSINESS.lastUpdate}
          </p>
          <p className="mt-4 text-gray-700 leading-relaxed">
            En {BUSINESS.name} valoramos tu privacidad. Esta politica describe
            que informacion recopilamos, como la utilizamos, con quien la
            compartimos y que derechos tienes sobre tus datos personales,
            incluido el uso de WhatsApp Business API (Meta) para comunicaciones
            transaccionales.
          </p>
        </header>

        <Section title="1. Responsable del tratamiento">
          <p>
            <strong>{BUSINESS.legalName}</strong> (en adelante &quot;
            {BUSINESS.name}&quot;, &quot;nosotros&quot; o &quot;la
            empresa&quot;), con RIF {BUSINESS.rif}, con domicilio en{' '}
            {BUSINESS.addressLine}, es el responsable del tratamiento de tus
            datos personales recabados a traves de nuestra plataforma de gestion
            del restaurante y las comunicaciones que mantenemos contigo.
          </p>
          <p>
            Para ejercer tus derechos o resolver cualquier duda, puedes
            contactarnos en{' '}
            <a
              href={`mailto:${BUSINESS.email}`}
              className="text-emerald-700 underline"
            >
              {BUSINESS.email}
            </a>{' '}
            o al telefono {BUSINESS.phone}.
          </p>
        </Section>

        <Section title="2. Datos que recopilamos">
          <p>Recopilamos unicamente los datos necesarios para operar el servicio:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>
              <strong>Identificacion:</strong> nombre, alias, numero de socio o
              accion (cuando aplica).
            </li>
            <li>
              <strong>Contacto:</strong> numero de telefono movil, correo
              electronico.
            </li>
            <li>
              <strong>Transaccionales:</strong> ordenes, consumos, pagos,
              cuentas por cobrar y saldos pendientes.
            </li>
            <li>
              <strong>Comunicaciones:</strong> mensajes enviados y recibidos a
              traves de WhatsApp (incluido numero de telefono, estado del
              mensaje y contenido de la plantilla enviada).
            </li>
            <li>
              <strong>Tecnicos:</strong> datos de acceso al panel interno
              (usuarios autorizados del restaurante), registros de auditoria y
              estadisticas basicas de uso.
            </li>
          </ul>
          <p>
            No recopilamos categorias especiales de datos (salud, opiniones
            politicas, religion, etc.).
          </p>
        </Section>

        <Section title="3. Finalidades del tratamiento">
          <p>Usamos tus datos para:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>Gestionar tus consumos, ordenes, facturas y pagos.</li>
            <li>
              Enviarte <strong>notificaciones transaccionales</strong> de pago
              pendiente, recordatorios de consumo y recibos, a traves de
              WhatsApp Business API (Meta).
            </li>
            <li>
              Cumplir con obligaciones contables, fiscales y legales aplicables
              en Venezuela.
            </li>
            <li>
              Mejorar el servicio, resolver incidencias y atender tus
              solicitudes.
            </li>
          </ul>
          <p>
            <strong>No utilizamos</strong> tus datos para publicidad masiva, ni
            los vendemos ni alquilamos a terceros.
          </p>
        </Section>

        <Section title="4. Uso de WhatsApp Business API (Meta)">
          <p>
            {BUSINESS.name} utiliza la plataforma oficial de{' '}
            <strong>WhatsApp Business API</strong> provista por Meta Platforms,
            Inc. para enviar notificaciones transaccionales a clientes con los
            que existe una relacion comercial previa (por ejemplo, para
            recordarte un consumo pendiente o enviarte el detalle de tu
            factura).
          </p>
          <p>
            Al utilizar WhatsApp como canal de comunicacion, tus datos
            (unicamente el numero de telefono, nombre y el contenido del mensaje
            transaccional) son procesados por Meta conforme a la{' '}
            <a
              href="https://www.whatsapp.com/legal/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 underline"
            >
              Politica de Privacidad de WhatsApp
            </a>
            {' '}y la{' '}
            <a
              href="https://www.whatsapp.com/legal/business-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 underline"
            >
              Politica Comercial de WhatsApp Business
            </a>
            .
          </p>
          <p>
            <strong>Derecho a oponerte:</strong> puedes pedirnos en cualquier
            momento que dejemos de enviarte mensajes por WhatsApp respondiendo{' '}
            <em>&quot;BAJA&quot;</em> o <em>&quot;STOP&quot;</em> al mismo chat,
            o escribiendonos a{' '}
            <a
              href={`mailto:${BUSINESS.email}`}
              className="text-emerald-700 underline"
            >
              {BUSINESS.email}
            </a>
            . En un plazo maximo de 48 horas dejaremos de enviarte
            comunicaciones, salvo aquellas estrictamente necesarias para
            gestionar una deuda activa.
          </p>
        </Section>

        <Section title="5. Base legal del tratamiento">
          <p>Tratamos tus datos sobre las siguientes bases legales:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>
              <strong>Ejecucion de un contrato:</strong> cuando consumes en
              nuestro local o abres una cuenta por cobrar.
            </li>
            <li>
              <strong>Obligaciones legales:</strong> requerimientos fiscales y
              contables venezolanos.
            </li>
            <li>
              <strong>Interes legitimo:</strong> envio de recordatorios de pago
              sobre consumos efectivamente realizados.
            </li>
            <li>
              <strong>Consentimiento:</strong> cuando nos autorizas
              expresamente a contactarte por canales adicionales.
            </li>
          </ul>
        </Section>

        <Section title="6. Destinatarios y terceros">
          <p>Compartimos tus datos unicamente con:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>
              <strong>Meta Platforms, Inc.</strong> — como proveedor de la
              infraestructura de WhatsApp Business API para entregar mensajes.
            </li>
            <li>
              <strong>Proveedores tecnologicos:</strong> hosting (VPS en
              infraestructura propia de OdinCodex) y servicios de correo
              transaccional, bajo acuerdos de tratamiento de datos.
            </li>
            <li>
              <strong>Autoridades competentes:</strong> cuando la ley lo
              requiera.
            </li>
          </ul>
          <p>
            No realizamos transferencias internacionales de datos fuera del
            marco impuesto por WhatsApp/Meta, cuyo flujo opera bajo sus propias
            garantias.
          </p>
        </Section>

        <Section title="7. Conservacion de los datos">
          <p>
            Conservamos tus datos mientras exista una relacion comercial activa
            y, tras finalizarla, durante los plazos legales aplicables
            (principalmente obligaciones contables y fiscales, que en Venezuela
            son de hasta 10 anos). Los registros tecnicos de mensajes WhatsApp
            (numero, estado de entrega, wamid) se conservan por un maximo de 24
            meses para auditoria y soporte.
          </p>
        </Section>

        <Section title="8. Seguridad">
          <p>
            Aplicamos medidas tecnicas y organizativas razonables: cifrado TLS
            en transito, control de accesos por rol, autenticacion con
            contrasena cifrada (bcrypt), copias de seguridad periodicas y
            segregacion de entornos. Ningun sistema es infalible, pero nos
            comprometemos a notificarte cualquier incidente relevante conforme
            a la ley.
          </p>
        </Section>

        <Section title="9. Tus derechos">
          <p>Tienes derecho a:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>Acceder a los datos que tenemos sobre ti.</li>
            <li>Rectificar datos inexactos.</li>
            <li>
              Solicitar la supresion cuando ya no sean necesarios (sujeto a
              obligaciones legales).
            </li>
            <li>Oponerte al envio de comunicaciones por WhatsApp o correo.</li>
            <li>
              Solicitar la portabilidad de los datos que hayas proporcionado.
            </li>
          </ul>
          <p>
            Para ejercer cualquiera de estos derechos, escribe a{' '}
            <a
              href={`mailto:${BUSINESS.email}`}
              className="text-emerald-700 underline"
            >
              {BUSINESS.email}
            </a>
            . Responderemos en un plazo maximo de 30 dias habiles.
          </p>
        </Section>

        <Section title="10. Menores de edad">
          <p>
            Nuestro servicio esta orientado a adultos. No recabamos a sabiendas
            datos de menores de 18 anos. Si detectamos datos de un menor, seran
            eliminados de inmediato.
          </p>
        </Section>

        <Section title="11. Cambios a esta politica">
          <p>
            Podemos actualizar esta politica periodicamente. La fecha de &quot;
            Ultima actualizacion&quot; en la parte superior indica la vigencia
            actual. Los cambios relevantes seran notificados por los canales
            habituales.
          </p>
        </Section>

        <Section title="12. Contacto">
          <p>
            Si tienes preguntas sobre esta politica o sobre el tratamiento de
            tus datos, contactanos en:
          </p>
          <ul className="list-disc pl-6 space-y-1">
            <li>
              Correo:{' '}
              <a
                href={`mailto:${BUSINESS.email}`}
                className="text-emerald-700 underline"
              >
                {BUSINESS.email}
              </a>
            </li>
            <li>Telefono: {BUSINESS.phone}</li>
            <li>Direccion: {BUSINESS.addressLine}</li>
            <li>
              Web:{' '}
              <a
                href={BUSINESS.website}
                className="text-emerald-700 underline"
              >
                {BUSINESS.website}
              </a>
            </li>
          </ul>
        </Section>

        <footer className="mt-10 pt-6 border-t border-gray-200 text-xs text-gray-400">
          © {new Date().getFullYear()} {BUSINESS.legalName}. Todos los derechos
          reservados.
        </footer>
      </article>
    </main>
  );
}
