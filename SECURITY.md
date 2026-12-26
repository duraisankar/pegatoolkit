# Security

## Report a problem

Please do not open a public issue for a security problem. Report it in private instead:

- [Report it on GitHub](https://github.com/duraisankar/pegatoolkit/security/advisories/new), or
- send a message to [Durai Sankar on LinkedIn](https://www.linkedin.com/in/duraisankar/).

Say what can go wrong, how to make it happen, and in which browser. **Never attach a real trace or log**, as they can hold customer data and passwords. Make a file that shows the problem with `npm run gen:trace` or `npm run gen:logs`, or describe what is in yours.

## What is supported

Only the current version, which is on [pegatoolkit.web.app](https://pegatoolkit.web.app/) and in the `main` branch.

## What counts

PegaToolKit reads files in the browser and sends them nowhere. So these matter most:

- anything that makes the site send out what is in an opened file, or lets it connect to another address
- a trace, log or zip that runs code in the page when it is opened
- something from an opened file that is kept in the browser, other than bookmarks and their notes
- real personal or customer data in this repository, such as in a demo file

A file that is only slow to open, or that fails with an error, is a normal bug. Open an issue for it, without the file.
