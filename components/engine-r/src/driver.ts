// The R side of the R engine. The engine writes this into its files folder and
// starts it with Rscript, once per document, in whatever environment the host
// chose (a container, or this computer). It reads one JSON request per line
// on stdin, evaluates the code with evaluate (as knitr does) in the global
// environment, and writes one JSON reply per line on stdout, prefixed so that
// stray output from user code cannot be mistaken for a reply.
//
// Kept as a string so it ships inside every bundle (the desktop app included).
// The R code uses no backticks or dollar-brace sequences, to stay a plain template.

export const REPLY_PREFIX = '\u001fkuraa\u001f';

export const R_DRIVER = String.raw`
local({
  PREFIX <- "\037kuraa\037"
  need <- c("evaluate", "jsonlite")
  missing <- need[!vapply(need, requireNamespace, logical(1), quietly = TRUE)]
  if (length(missing)) {
    cat(PREFIX, '{"type":"fatal","message":"Running R chunks needs the ', paste(missing, collapse = " and "),
        ' package(s). Install with install.packages(c(', paste0('\\"', missing, '\\"', collapse = ", "), '))."}', "\n", sep = "")
    quit(save = "no", status = 3)
  }

  # The process's real standard output: evaluate() captures what code prints
  # (stdout() is sunk while a chunk runs), and a request sent from inside a
  # chunk, such as install.packages(), must still reach the host.
  out <- if (file.exists("/dev/stdout")) file("/dev/stdout", open = "w") else stdout()
  send <- function(x) {
    json <- jsonlite::toJSON(x, auto_unbox = TRUE, null = "null", na = "null", digits = NA, force = TRUE)
    # In one piece: an interrupt does not come between the parts of a line.
    cat(paste0(PREFIX, json, "\n"), file = out)
    flush(out)
  }

  or <- function(a, b) if (is.null(a) || length(a) == 0) b else a

  # Chunk options as knitr reads them: {r label, fig.width = 6, eval = FALSE}.
  chunk_options <- function(text) {
    if (!nzchar(trimws(text)) || !requireNamespace("knitr", quietly = TRUE)) return(list())
    parse <- get("parse_params", envir = asNamespace("knitr"))
    opts <- parse(text)
    lapply(opts, function(v) if (is.language(v)) eval(v, globalenv()) else v)
  }

  device <- if (requireNamespace("ragg", quietly = TRUE)) {
    function(file, w, h, res) ragg::agg_png(file, width = w, height = h, units = "in", res = res)
  } else {
    function(file, w, h, res) grDevices::png(file, width = w, height = h, units = "in", res = res)
  }

  show_value <- function(x, visible) {
    if (!visible) return(invisible(NULL))
    if (is.data.frame(x)) return(structure(list(df = x), class = "kuraa_table"))
    print(x)
    invisible(NULL)
  }

  cells <- function(col) {
    out <- tryCatch({
      if (is.list(col)) vapply(col, function(e) paste(format(e), collapse = " "), character(1))
      else format(col, trim = TRUE, justify = "none")
    }, error = function(e) as.character(col))
    if (!is.list(col)) out[is.na(col)] <- "NA"
    unname(out)
  }

  table_output <- function(df) {
    k <- min(nrow(df), 1000L)
    part <- df[seq_len(k), , drop = FALSE]
    data <- lapply(seq_along(part), function(i) I(cells(part[[i]])))
    rn <- attr(df, "row.names")
    list(type = "table", columns = I(names(df)),
         types = I(vapply(df, function(c) class(c)[1], character(1), USE.NAMES = FALSE)),
         data = data, rownames = if (is.character(rn)) I(rownames(part)) else NULL,
         nrow = nrow(df), ncol = ncol(df))
  }

  error_text <- function(e) {
    call <- conditionCall(e)
    where <- if (is.null(call)) "" else paste0(" in ", paste(deparse(call, width.cutoff = 80L)[1], collapse = ""))
    paste0("Error", where, ": ", conditionMessage(e))
  }

  run <- function(req) {
    if (!is.null(req$dir) && dir.exists(req$dir)) setwd(req$dir)
    opts <- tryCatch(chunk_options(or(req$options, "")), error = function(e) list())
    if (isFALSE(opts$eval)) return(list(outputs = list(list(type = "note", text = "Not run: the chunk has eval = FALSE."))))
    dim <- or(opts$fig.dim, c(NA, NA))
    w <- as.numeric(or(opts$fig.width, if (is.na(dim[1])) 7 else dim[1]))
    h <- as.numeric(or(opts$fig.height, if (is.na(dim[2])) 5 else dim[2]))
    res <- evaluate::evaluate(req$code, envir = globalenv(), stop_on_error = 1L,
                              output_handler = evaluate::new_output_handler(value = show_value))
    res <- tryCatch(get("merge_low_plot", envir = asNamespace("knitr"))(res), error = function(e) res)
    outputs <- list()
    add <- function(x) outputs[[length(outputs) + 1L]] <<- x
    plots <- 0L
    for (r in res) {
      if (evaluate::is.source(r)) next
      if (is.character(r)) add(list(type = "text", text = paste(r, collapse = "")))
      else if (inherits(r, "recordedplot")) {
        plots <- plots + 1L
        file <- file.path(req$out, sprintf("%s-%d.png", req$id, plots))
        device(file, w, h, 192)
        tryCatch(grDevices::replayPlot(r), finally = grDevices::dev.off())
        add(list(type = "image", file = file, width = round(w * 96), height = round(h * 96)))
      }
      else if (inherits(r, "error")) add(list(type = "error", text = error_text(r)))
      else if (inherits(r, "warning")) add(list(type = "warning", text = paste0("Warning: ", conditionMessage(r))))
      else if (inherits(r, "message")) add(list(type = "message", text = conditionMessage(r)))
      else if (inherits(r, "kuraa_table")) add(table_output(r$df))
    }
    list(outputs = outputs)
  }

  # Where requests come from: standard input, or, where states are kept (below), the worker's own FIFO.
  con <- NULL

  # The workspace's library comes first; the environment's own packages after it.
  ws_lib <- Sys.getenv("KURAA_R_LIB")
  if (nzchar(ws_lib) && dir.exists(ws_lib)) .libPaths(c(ws_lib, .libPaths()))
  env_libs <- normalizePath(setdiff(.libPaths(), ws_lib), mustWork = FALSE)

  # install.packages() and remove.packages() ask the host: the library is
  # read-only here and there is no network. The chunk waits for the answer.
  # Each asking has a number, which its answer carries: the answer to an asking
  # whose chunk was interrupted comes when the host has done with it, and is
  # not the answer to the next chunk's asking.
  asked <- 0L
  ask_host <- function(type, pkgs) {
    pkgs <- as.character(unlist(pkgs))
    asked <<- asked + 1L
    id <- asked
    send(list(type = type, id = id, refs = I(pkgs)))
    repeat {
      line <- readLines(con, n = 1L, warn = FALSE)
      if (!length(line)) stop("The host went away before it answered.", call. = FALSE)
      answer <- tryCatch(jsonlite::fromJSON(line, simplifyVector = FALSE), error = function(e) NULL)
      if (is.list(answer) && identical(answer$type, "done") && isTRUE(answer$id == id)) break
    }
    if (!isTRUE(answer$ok)) stop(answer$message, call. = FALSE)
    message(answer$message)
    invisible(NULL)
  }
  hooks <- list(
    install.packages = function(pkgs, ...) ask_host("install", pkgs),
    remove.packages = function(pkgs, ...) ask_host("remove", pkgs)
  )
  for (name in names(hooks)) {
    for (env in list(asNamespace("utils"), as.environment("package:utils"))) {
      unlockBinding(name, env)
      assign(name, hooks[[name]], envir = env)
      lockBinding(name, env)
    }
  }

  # Packages loaded from the environment itself (not base R, not the workspace's
  # library): the host records them, so the workspace works where they are missing.
  # The driver's own packages, and what they load, are not the workspace's: warm
  # them up now and take what is loaded as the baseline, plus what the driver's
  # packages depend on (some load only later, like ragg for the first plot).
  invisible(tryCatch({
    evaluate::evaluate("NULL", envir = new.env(), output_handler = evaluate::new_output_handler(value = show_value))
    chunk_options("x, a = 1")
  }, error = function(e) NULL))
  infra <- c("evaluate", "jsonlite", "knitr", "ragg")
  infra <- unique(c(loadedNamespaces(), infra, unlist(tools::package_dependencies(infra, db = utils::installed.packages(), recursive = TRUE))))
  used_from_environment <- function() {
    used <- list()
    for (ns in setdiff(loadedNamespaces(), infra)) {
      d <- tryCatch(utils::packageDescription(ns), error = function(e) NULL, warning = function(w) NULL)
      if (!is.list(d) || !is.null(d$Priority)) next
      where <- tryCatch(normalizePath(dirname(getNamespaceInfo(ns, "path")), mustWork = FALSE), error = function(e) "")
      if (where %in% env_libs) used[[length(used) + 1L]] <- list(name = ns, version = d$Version)
    }
    used
  }

  # ---------------------------------------------------------------------------
  # Kept states (0842). Where R can fork (not on Windows), this process is a
  # supervisor that runs no chunk: a worker it forks runs them, and after a
  # chunk that ran in full the worker forks a copy of itself that waits, holding
  # the state, until it is asked to fork a new worker (going back to that state)
  # or to end. Going back to a fresh session forks the supervisor. Copies share
  # memory until written, so a kept state costs about what R held when it was
  # kept: they are kept within KURAA_R_KEEP_MB, and KURAA_R_KEEP_MOST at most.
  #
  # The supervisor talks to the host through a reader it forks (R defers an
  # interrupt while it waits on standard input, and the supervisor must pass
  # Stop on at once), and to each worker and kept state through a FIFO of its
  # own, which the supervisor holds open: when it goes, they read the end, and
  # end too. Each kept state is a file in the folder of kept states, saying its
  # process, its size and how long its chunk took; the worker writes them, the
  # supervisor reads them.
  KEY <- "^(fresh|[0-9a-f]{16})$"
  keeping <- .Platform$OS.type == "unix" && !identical(Sys.getenv("KURAA_R_KEEP"), "0") &&
    requireNamespace("parallel", quietly = TRUE)
  budget <- suppressWarnings(as.numeric(Sys.getenv("KURAA_R_KEEP_MB", "1024")))
  if (is.na(budget) || budget <= 0) keeping <- FALSE
  most <- suppressWarnings(as.integer(Sys.getenv("KURAA_R_KEEP_MOST", "10")))
  if (is.na(most) || most < 1L) most <- 10L
  jit <- compiler::enableJIT(-1)
  fork <- function() parallel:::mcfork(estranged = TRUE)
  forked <- function(p) inherits(p, "masterProcess")
  # A forked process ends here, at once: none of R's ending (the session's temporary folder is the supervisor's).
  end_now <- function() parallel:::mcexit(0L)
  alive <- function(pid) isTRUE(tryCatch(tools::pskill(pid, 0L), error = function(e) FALSE))
  kept_dir <- file.path(tempdir(), "kuraa-kept")
  # A FIFO made (opening one to read and write makes it).
  make_fifo <- function(path) {
    unlink(path)
    close(fifo(path, "w+"))
  }
  entry_file <- function(key) file.path(kept_dir, paste0("k-", key))
  # The states kept, from their files: key, process, MB, ms, when.
  kept_states <- function() {
    files <- list.files(kept_dir, pattern = "^k-")
    rows <- lapply(files, function(f) {
      v <- tryCatch(scan(file.path(kept_dir, f), quiet = TRUE), error = function(e) numeric())
      if (length(v) != 4L) return(NULL)
      list(key = substring(f, 3L), pid = as.integer(v[1]), mb = v[2], ms = v[3], at = v[4])
    })
    Filter(Negate(is.null), rows)
  }

  # In a worker: what the supervisor said before the request it passes on (whether it went back to a kept state), and
  # its writers to the kept states it made, held so each can open its FIFO; a kept state lets them go.
  was <- NULL
  holds <- list()
  # In the supervisor: every connection it holds, let go of in a worker it forks.
  held <- list()

  # A line from the host, read as a request to run code: NULL for anything else
  # (an answer to install.packages() that came after its chunk was interrupted,
  # or the supervisor's word before one).
  request <- function(line) {
    req <- tryCatch(jsonlite::fromJSON(line, simplifyVector = FALSE), error = function(e) NULL)
    if (!is.list(req) || identical(req$type, "done")) return(NULL)
    if (identical(req$type, "exit")) end_now()
    if (identical(req$type, "was")) {
      was <<- isTRUE(req$restored)
      return(NULL)
    }
    req
  }

  # Keep the state after a chunk, under its key: a copy of this worker, forked, waiting. Within the budget: past it, the
  # state kept whose chunk ran quickest goes first, and one larger than all of it is not kept.
  keep_state <- function(key, ms) {
    mb <- sum(gc(full = FALSE)[, 2])
    if (mb > budget) return(invisible())
    states <- kept_states()
    if (any(vapply(states, function(s) identical(s$key, key) && alive(s$pid), logical(1)))) return(invisible())
    repeat {
      states <- Filter(function(s) alive(s$pid), states)
      if (length(states) < most && sum(vapply(states, function(s) s$mb, 0)) + mb <= budget) break
      if (!length(states)) return(invisible())
      quickest <- states[[which.min(vapply(states, function(s) s$ms, 0))]]
      let_go(quickest)
      states <- Filter(function(s) !identical(s$key, quickest$key), states)
    }
    path <- file.path(kept_dir, paste0(key, ".fifo"))
    make_fifo(path)
    # Held before it forks, so the copy lets go of its own writer with the others.
    holds[[key]] <<- fifo(path, "w+", blocking = TRUE)
    p <- fork()
    if (forked(p)) kept_state(path)
    writeLines(paste(p$pid, mb, ms, as.numeric(Sys.time())), entry_file(key))
    invisible()
  }

  # Ask a kept state to end, and forget it.
  let_go <- function(s) {
    unlink(entry_file(s$key))
    w <- tryCatch(fifo(file.path(kept_dir, paste0(s$key, ".fifo")), "w", blocking = FALSE), error = function(e) NULL, warning = function(w) NULL)
    if (!is.null(w)) {
      tryCatch({ writeLines("exit", w); flush(w) }, error = function(e) NULL)
      close(w)
    } else tools::pskill(s$pid, tools::SIGKILL)
    h <- holds[[s$key]]
    if (!is.null(h)) {
      close(h)
      holds[[s$key]] <<- NULL
    }
  }

  # A kept state: it waits on its FIFO, and forks a worker when asked; it ends when asked, or when no one holds its
  # FIFO any more (the supervisor gone).
  kept_state <- function(path) {
    for (h in holds) try(close(h), silent = TRUE)
    holds <<- list()
    try(close(con), silent = TRUE)
    tryCatch({
      mine <- fifo(path, "r", blocking = TRUE)
      repeat {
        line <- tryCatch(readLines(mine, n = 1L, warn = FALSE), interrupt = function(e) "")
        if (!length(line) || identical(line, "exit")) break
        if (startsWith(line, "spawn ")) {
          q <- fork()
          if (forked(q)) {
            try(close(mine), silent = TRUE)
            worker(substring(line, 7L))
          }
        }
      }
    }, error = function(e) NULL)
    end_now()
  }

  # Run a request and send its answer.
  answer <- function(req) {
    began <- proc.time()[["elapsed"]]
    reply <- tryCatch(run(req),
      error = function(e) list(outputs = list(list(type = "error", text = paste("The runner failed:", conditionMessage(e))))))
    failed <- any(vapply(reply$outputs, function(o) identical(o$type, "error"), logical(1)))
    asked <- keeping && ((is.character(req$keep) && grepl(KEY, req$keep)) || is.character(req$restore))
    if (keeping && !failed && is.character(req$keep) && grepl(KEY, req$keep) && req$keep != "fresh")
      tryCatch(keep_state(req$keep, (proc.time()[["elapsed"]] - began) * 1000), error = function(e) NULL)
    reply$type <- "result"
    reply$id <- req$id
    reply$fromEnvironment <- tryCatch(used_from_environment(), error = function(e) list())
    if (asked) reply$kept <- I(vapply(Filter(function(s) alive(s$pid), kept_states()), function(s) s$key, ""))
    if (!is.null(was)) {
      reply$restored <- was
      was <<- NULL
    }
    send(reply)
  }

  # Read requests from con and answer them, until it ends.
  serve <- function() {
    repeat {
      line <- NULL
      tryCatch(line <- readLines(con, n = 1L, warn = FALSE), interrupt = function(e) NULL)
      if (is.null(line)) next
      if (!length(line)) break
      if (is.na(line) || !nzchar(line)) next
      # An interrupt R has yet to act on came too late for the request before
      # (Stop pressed as its chunk finished): it is not this request's.
      tryCatch(Sys.sleep(0), interrupt = function(e) NULL)
      # All of a request is under the interrupt handler, to the sending of its
      # answer: an interrupt nothing catches ends R, and with it the session
      # (Stop arrives while the answer is put together, too). Interrupted, it
      # still answers, so the host is not left waiting.
      req <- NULL
      begun <- FALSE
      repeat {
        answered <- tryCatch({
          if (!begun) {
            begun <- TRUE
            req <- request(line)
            if (!is.null(req)) answer(req)
          } else {
            if (is.null(req)) req <- request(line)
            if (!is.null(req)) {
              # On a line of its own, whatever of the answer was written before.
              cat("\n", file = out)
              send(list(type = "result", id = req$id, interrupted = TRUE, outputs = list(), fromEnvironment = list()))
            }
          }
          TRUE
        }, interrupt = function(e) FALSE)
        if (answered) break
      }
    }
  }

  # A worker, forked: it reads its requests from its FIFO, which the supervisor holds, and ends with it.
  worker <- function(path) {
    tryCatch({
      for (h in held) try(close(h), silent = TRUE)
      held <<- list()
      compiler::enableJIT(jit)
      # An interrupt pending in what it was forked from is not this worker's.
      tryCatch(Sys.sleep(0), interrupt = function(e) NULL)
      con <<- fifo(path, "r", blocking = TRUE)
      writeLines(as.character(Sys.getpid()), paste0(path, ".pid"))
      serve()
    }, error = function(e) cat("R's worker failed: ", conditionMessage(e), "\n", sep = "", file = stderr()), interrupt = function(e) NULL)
    end_now()
  }

  if (!keeping) {
    con <- file("stdin", open = "r")
    send(list(type = "ready", r = R.version.string, keeps = FALSE))
    serve()
  } else {
    dir.create(kept_dir, showWarnings = FALSE)
    # The reader: the host's lines, passed on as they come, then "eof".
    from_host <- file.path(kept_dir, "in.fifo")
    make_fifo(from_host)
    inp <- fifo(from_host, "w+", blocking = FALSE)
    held <- list(inp)
    reader <- fork()
    if (forked(reader)) {
      tryCatch({
        to <- fifo(from_host, "w", blocking = TRUE)
        stdin_con <- file("stdin", open = "r")
        repeat {
          line <- tryCatch(readLines(stdin_con, n = 1L, warn = FALSE), interrupt = function(e) NULL)
          if (is.null(line)) next
          if (!length(line)) break
          writeLines(line, to)
          flush(to)
        }
        writeLines('{"type":"eof"}', to)
        flush(to)
      }, error = function(e) NULL)
      end_now()
    }

    spawned <- 0L
    # A new worker's FIFO, held by the supervisor.
    next_fifo <- function() {
      spawned <<- spawned + 1L
      path <- file.path(kept_dir, paste0("w", spawned, ".fifo"))
      make_fifo(path)
      list(path = path, con = fifo(path, "w+", blocking = TRUE))
    }
    # The supervisor's writers to the kept states' FIFOs, by key, with the process each was opened for: opened before
    # the worker that made them may go, so that they do not read the end of it.
    writers <- list()
    held_now <- function() c(list(inp), lapply(unname(writers), function(w) w$con), if (!is.null(live)) list(live$con))
    hold_kept <- function() {
      states <- kept_states()
      pids <- setNames(vapply(states, function(s) s$pid, 0L), vapply(states, function(s) s$key, ""))
      for (k in names(writers)) {
        if (identical(unname(pids[k]), writers[[k]]$pid)) next
        try(close(writers[[k]]$con), silent = TRUE)
        writers[[k]] <<- NULL
      }
      for (k in setdiff(names(pids), names(writers))) {
        w <- tryCatch(fifo(file.path(kept_dir, paste0(k, ".fifo")), "w+", blocking = TRUE), error = function(e) NULL, warning = function(w) NULL)
        if (!is.null(w)) writers[[k]] <<- list(con = w, pid = unname(pids[k]))
      }
      held <<- held_now()
    }
    live <- NULL
    # A worker from the supervisor itself: a fresh session.
    fresh_worker <- function() {
      f <- next_fifo()
      held <<- c(held, list(f$con))
      p <- fork()
      if (forked(p)) worker(f$path)
      list(pid = p$pid, con = f$con, path = f$path)
    }
    # A worker forked from a kept state (or a fresh one), in place of the worker there is: whether it went back.
    restore <- function(key) {
      hold_kept()
      if (identical(key, "fresh")) {
        w <- fresh_worker()
      } else {
        s <- Filter(function(s) identical(s$key, key), kept_states())
        if (!length(s) || !alive(s[[1]]$pid) || is.null(writers[[key]])) return(FALSE)
        f <- next_fifo()
        writeLines(paste("spawn", f$path), writers[[key]]$con)
        flush(writers[[key]]$con)
        pid_file <- paste0(f$path, ".pid")
        for (i in 1:1000) {
          if (file.exists(pid_file) || !alive(s[[1]]$pid)) break
          Sys.sleep(0.01)
        }
        pid <- suppressWarnings(as.integer(tryCatch(readLines(pid_file, warn = FALSE)[1], error = function(e) NA)))
        if (is.na(pid)) {
          try(close(f$con), silent = TRUE)
          return(FALSE)
        }
        w <- list(pid = pid, con = f$con, path = f$path)
      }
      if (!is.null(live)) {
        tryCatch({ writeLines('{"type":"exit"}', live$con); flush(live$con) }, error = function(e) NULL)
        try(close(live$con), silent = TRUE)
      }
      live <<- w
      held <<- held_now()
      TRUE
    }
    tell <- function(line) {
      writeLines(line, live$con)
      flush(live$con)
    }
    # Every process of the session ended, and the supervisor with them.
    finish <- function(status) {
      pids <- c(reader$pid, if (!is.null(live)) live$pid, vapply(kept_states(), function(s) s$pid, 0L))
      for (pid in pids) tools::pskill(pid, tools::SIGKILL)
      quit(save = "no", status = status)
    }
    handle <- function(line) {
      req <- tryCatch(jsonlite::fromJSON(line, simplifyVector = FALSE), error = function(e) NULL)
      if (is.list(req) && identical(req$type, "eof")) finish(0L)
      if (is.list(req) && is.character(req$restore) && grepl(KEY, req$restore)) {
        ok <- restore(req$restore)
        tell(if (ok) '{"type":"was","restored":true}' else '{"type":"was","restored":false}')
      }
      tell(line)
    }

    live <- fresh_worker()
    send(list(type = "ready", r = R.version.string, keeps = TRUE))
    repeat {
      tryCatch({
        line <- readLines(inp, n = 1L, warn = FALSE)
        if (length(line)) suspendInterrupts(handle(line))
        else Sys.sleep(0.02)
        # Kept states whose worker went before them are this process's, where it is the container's first: ended,
        # they are let go of here.
        parallel:::readChildren(0)
        if (!alive(live$pid)) {
          cat("R's session ended.\n", file = stderr())
          finish(1L)
        }
      }, interrupt = function(e) tools::pskill(live$pid, tools::SIGINT))
    }
  }
})
`;
