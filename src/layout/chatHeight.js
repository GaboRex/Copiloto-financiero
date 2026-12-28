// Alto del chat: toda la pantalla menos la cabecera y la barra inferior (móvil) o el margen de la
// página (escritorio), para que solo se desplacen los mensajes. Lo comparten la página y su
// esqueleto; vive aparte para no adelantar la descarga de la página.
export const CHAT_HEIGHT = "h-[calc(100dvh-3.4rem-1.25rem-5.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:h-[calc(100dvh-4rem)]";
