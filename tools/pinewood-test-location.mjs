// LAPS=3 runs the endurance race; the default is the one-lap sprint.
globalThis.location = new URL('http://localhost/?track=pinewood' + (process.env.LAPS ? '&laps=' + process.env.LAPS : ''))
