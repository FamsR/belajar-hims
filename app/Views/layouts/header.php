<nav class="navbar navbar-dark bg-primary px-4">
    <a class="navbar-brand fw-bold" href="#">
        HIMS - Hospital Management Information System
    </a>

    <div class="d-flex align-items-center gap-3">
        <span class="text-white">
            <?= esc(session()->get('username')) ?>
        </span>

        <form action="<?= base_url('logout') ?>" method="post">
            <?= csrf_field() ?>

            <button type="submit" class="btn btn-outline-light btn-sm">
                Logout
            </button>
        </form>
    </div>
</nav>