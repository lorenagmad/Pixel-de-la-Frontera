// xapi.js
// Envío de trazas xAPI (perfil xAPI-SG) al LRS de INDESS
//
// Uso:
//   import { xapi } from "./xapi.js";
//   xapi.start();
//   xapi.access("escenas/playa", "Playa");
//   xapi.interact("items/llave", "Llave");
//   xapi.select("preguntas/p1", "Pregunta 1", "b", true);
//   xapi.progress("niveles/1", "Nivel 1", 0.5);
//   xapi.complete("niveles/1", "Nivel 1", { score: 80, durationSec: 330 });
//   xapi.complete("", null, { durationSec: 1200 }); // juego completado

const LRS = {
  endpoint: "https://intraindess.uca.es/xapi-juego/",
  key: "53953de6e4e32ad7ef29e9d1348fe6ac5d7e4f658c58a40dd8d84189e8a57c90",
  secret: "0b7dd7066e936aefc8ffef184e7c1a58a410ccaf78a340f153099ea88a43f7d5",
};

const GAME_ID = "https://lorenagmad.github.io/Pixel-de-la-Frontera"; // IRI único del juego (URL del repo)
const GAME_NAME = "Píxel de la Frontera · Operación Feria"; // Nombre del juego

// Identificador anónimo del jugador (se mantiene entre partidas)
function getPlayerId() {
  let id = localStorage.getItem("xapi_player");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("xapi_player", id);
  }
  return id;
}

// Identificador de la partida actual
const registration = crypto.randomUUID();

const actor = {
  objectType: "Agent",
  name: getPlayerId(),
  account: { homePage: GAME_ID, name: getPlayerId() },
};

export async function sendStatement(verbId, verbName, object, extra = {}) {
  const statement = {
    id: crypto.randomUUID(),
    actor,
    verb: { id: verbId, display: { "es-ES": verbName } },
    object,
    context: {
      registration,
      contextActivities: {
        grouping: [
          {
            id: GAME_ID,
            objectType: "Activity",
            definition: { name: { "es-ES": GAME_NAME } },
          },
        ],
      },
      ...extra.context,
    },
    ...(extra.result && { result: extra.result }),
    timestamp: new Date().toISOString(),
  };

  try {
    const res = await fetch(LRS.endpoint + "statements", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Experience-API-Version": "1.0.3",
        Authorization: "Basic " + btoa(LRS.key + ":" + LRS.secret),
      },
      body: JSON.stringify(statement),
    });
    if (!res.ok) console.warn("xAPI error", res.status, await res.text());
  } catch (e) {
    console.warn("xAPI no enviado", e); // nunca debe romper el juego
  }
}

// Ayudante para crear actividades
export function activity(path, name, type) {
  return {
    objectType: "Activity",
    id: path ? `${GAME_ID}/${path}` : GAME_ID,
    definition: {
      name: { "es-ES": name || GAME_NAME },
      type: type,
    },
  };
}

// Tipos de actividad y verbos xAPI-SG
export const TYPES = {
  game: "https://w3id.org/xapi/seriousgames/activity-types/serious-game",
  level: "https://w3id.org/xapi/seriousgames/activity-types/level",
  area: "https://w3id.org/xapi/seriousgames/activity-types/area",
  item: "https://w3id.org/xapi/seriousgames/activity-types/item",
  question: "https://w3id.org/xapi/seriousgames/activity-types/question",
};

export const VERBS = {
  initialized: ["http://adlnet.gov/expapi/verbs/initialized", "inició"],
  accessed: ["https://w3id.org/xapi/seriousgames/verbs/accessed", "accedió"],
  interacted: ["http://adlnet.gov/expapi/verbs/interacted", "interactuó"],
  selected: ["https://w3id.org/xapi/adb/verbs/selected", "seleccionó"],
  progressed: ["http://adlnet.gov/expapi/verbs/progressed", "progresó"],
  completed: ["http://adlnet.gov/expapi/verbs/completed", "completó"],
};

// Atajos para usar en el juego
export const xapi = {
  start: () =>
    sendStatement(...VERBS.initialized, activity("", GAME_NAME, TYPES.game)),

  access: (path, name) =>
    sendStatement(...VERBS.accessed, activity(path, name, TYPES.area)),

  interact: (path, name) =>
    sendStatement(...VERBS.interacted, activity(path, name, TYPES.item)),

  select: (path, name, response, success) =>
    sendStatement(...VERBS.selected, activity(path, name, TYPES.question), {
      result: { response: String(response), ...(success !== undefined && { success }) },
    }),

  progress: (path, name, progress) =>
    sendStatement(...VERBS.progressed, activity(path, name, TYPES.level), {
      result: {
        extensions: { "https://w3id.org/xapi/seriousgames/extensions/progress": progress },
      },
    }),

  complete: (path, name, { success = true, score, durationSec } = {}) =>
    sendStatement(...VERBS.completed, activity(path, name, path ? TYPES.level : TYPES.game), {
      result: {
        completion: true,
        success,
        ...(score !== undefined && { score: { raw: score } }),
        ...(durationSec !== undefined && { duration: `PT${durationSec}S` }),
      },
    }),
};
