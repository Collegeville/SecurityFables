# SecurityFables content

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play SecurityFables](https://collegeville.github.io/SecurityFables/).

Every question lives here, one entry per question, in plain YAML you can edit on github.com. The format is ResearchFables' format, with pictures and link checks added.

- `types.yml`: the six puzzle types, each with a name and badge. A new type is one entry here and one file in `questions/`.
- `styles.yml`: the three question styles (assumption check, scene, spot the flaw).
- `sources.yml`: every source a question may cite, with its link, the date it was checked, and whether it was verified.
- `questions/`: one file per type.

## A question

Questions use ResearchFables’ format (see its content/README.md), with two additions:

```yaml
  scene:                       # optional: a picture of an email, text message or web page
    kind: email                # email | text | page
    from: "North Bank <alerts@northbank-secure.example>"   # email and text
    subject: "Final notice"    # email
    url: "https://accounts.example/signup"                 # page: the address bar
    title: "Create your account"                           # page
    body: "One paragraph of text."
    links:
      - text: "Confirm now"
        href: "https://northbank-secure.example/confirm"
  link_claims:                 # which site each link really opens; the build parses the address
    - link: 1
      host: northbank-secure.example
      is: true
```

## Rules the build enforces

Besides the shared rules (a known source, type and style; exactly one best choice; a reviewer for reviewed questions; no unverified sources in reviewed questions):

- every domain in the question is invented: example.com, example.net, example.org, or a name ending in .example, .test or .invalid;
- no real company or brand names, in the text or inside an address;
- a scene has what its kind needs, and every link is an https address;
- every link claim is true when the address is parsed, and names a host shown in the question.

## Rules for writers

1. Every question traces to a named source: NIST, CISA, the FTC, OWASP, the FIDO Alliance. Write in our own words.
2. Teach recognition and defense only. Never anything that would work as an attack.
3. Invent every company, person and address. Never imitate a real organization's name, logo or page.
4. Wrong answers are common beliefs, not foolish ones. Where something is safe, let that be the answer sometimes.

