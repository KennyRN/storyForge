# Formatting Guide

Each part shows what to type, then what you get. Click on a line to see the marks behind it.

## Headings

```
# Largest heading
## Second
### Third
#### Fourth
##### Fifth
###### Smallest heading
```

### Third
#### Fourth
##### Fifth
###### Smallest heading

## Bold, italic and strikethrough

```
**bold** or __bold__
*italic* or _italic_
***bold and italic***
~~struck through~~ or ~struck through~
**bold with _italic_ inside**
```

**bold** or __bold__

*italic* or _italic_

***bold and italic***

~~struck through~~ or ~struck through~

**bold with _italic_ inside**

## Small, raised and underlined text

```
H<sub>2</sub>O
10<sup>th</sup>
<ins>underlined</ins>
Press <kbd>Return</kbd>
```

H<sub>2</sub>O

10<sup>th</sup>

<ins>underlined</ins>

Press <kbd>Return</kbd>

## Paragraphs and line breaks

Leave a blank line to start a new paragraph. To break a line without starting a paragraph, end it with a backslash or two spaces.

```
First line\
Second line
```

First line\
Second line

## Lists

```
- a bullet
- another
  - one inside it

1. first
2. second
   1. a step inside it
```

- a bullet
- another
  - one inside it

1. first
2. second
   1. a step inside it

Bullets can also start with `*` or `+`.

## Task lists

```
- [ ] to do
- [x] done
```

- [ ] to do
- [x] done

In your own documents, click a box to tick it.

## Links

```
[a website](https://example.com)
[another document](Notes/Plan.md)
[a heading in this document](#tables)
[the same link, kept elsewhere][site]
https://example.com

[site]: https://example.com
```

[a website](https://example.com)

[another document](Notes/Plan.md)

[a heading in this document](#tables)

[the same link, kept elsewhere][site]

https://example.com

[site]: https://example.com

Hold ⌘ (Ctrl on Windows) and click a link to open it. Write a space in a document's name as `%20`, as in `My%20Plan.md`.

## Images

```
![what the picture shows](Pictures/garden.png)
```

The picture shows in place of that line. It can be PNG, JPEG, GIF or WebP, and it has to be somewhere in the same notebook or project. Pictures on the web aren't loaded.

## Quotes

```
> A quotation.
>
> > A quotation inside it.
```

> A quotation.
>
> > A quotation inside it.

## Alerts

There are five. The first line holds only the kind, and the text starts on the next.

```
> [!NOTE]
> Worth knowing.
```

> [!NOTE]
> Worth knowing.

> [!TIP]
> Helpful advice.

> [!IMPORTANT]
> Needed to get it right.

> [!WARNING]
> Needs attention now.

> [!CAUTION]
> What could go wrong.

## Code

````
`code` in a line

```js
const beds = 4;
```
````

`code` in a line

```js
const beds = 4;
```

## Tables

Colons in the second row line up a column: left, centre or right.

```
| Crop | Bed | Sown |
| :--- | :-: | ---: |
| Peas |  2  |   40 |
| Kale |  3  |   12 |
```

| Crop | Bed | Sown |
| :--- | :-: | ---: |
| Peas |  2  |   40 |
| Kale |  3  |   12 |

Click in a table to see and change the text that makes it. To put a `|` inside a cell, type `\|`.

## Dividing line

```
---
```

---

Leave a blank line above it, or the line before it becomes a heading.

## Footnotes

```
A claim that needs a source.[^1]

[^1]: The source.
```

A claim that needs a source.[^1]

[^1]: The source.

## Hidden comments

```
<!-- Only you see this. -->
```

<!-- Only you see this. -->

## Showing a mark as it is

Put a backslash before it.

```
\*not italic\*
```

\*not italic\*
