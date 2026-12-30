// Every failure Orbit can explain, in words a person can act on.
//   status    what the browser gets back
//   reconnect the platform no longer accepts the connection
//   retry     it is safe and sensible to try again
//   unsure    the request may have gone through although no answer came
//   after     milliseconds the platform asked us to wait

export class Problem extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    Object.assign(this, extra);
  }
}

export const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
