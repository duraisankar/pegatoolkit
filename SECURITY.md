# Security

## Report a problem

Please do not open a public issue for a security problem. Report it in private instead:

- [Report it on GitHub](https://github.com/duraisankar/pegatoolkit/security/advisories/new), or
- send a message to [Durai Sankar on LinkedIn](https://www.linkedin.com/in/duraisankar/).

Say what can go wrong, how to make it happen, and in which browser. **Never attach a real trace or log**, as they can hold customer data and passwords. Make a file that shows the problem with `npm run gen:trace` or `npm run gen:logs`, or describe what is in yours.

## What is supported

Only the current version, which is on [pegatoolkit.web.app](https://pegatoolkit.web.app/) and in the `main` branch.

## What counts

PegaToolKit reads files in the browser and sends them nowhere. Only the REST client connects to other servers, with the requests that its user sends. So these matter most:

- anything that makes the site send out what is in an opened file, or lets it connect to another address
- anything that makes the REST client send a request by itself, send it elsewhere, or show an answer as a page instead of as text
- a password or token that the REST client stores although the user did not choose so, except in the places that its page names
- a trace, log, zip, JSON, token or Base64 that runs code in the page when it is opened
- a token, secret or key that the JWT decoder keeps or sends, or a signature that it wrongly says fits
- something from an opened file that is kept in the browser, other than bookmarks and their notes, and what the REST client says it keeps
- real personal or customer data in this repository, such as in a demo file

A file that is only slow to open, or that fails with an error, is a normal bug. Open an issue for it, without the file.
