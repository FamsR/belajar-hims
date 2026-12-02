<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">

    <title>Data Pasien - HIMS</title>
</head>

<body class="bg-light d-flex flex-column min-vh-100">

    <?= $this->include('layouts/header') ?>

    <div class="d-flex flex-grow-1">

        <?= $this->include('layouts/sidebar') ?>

        <main class="flex-grow-1 p-4">
            <?php if (session()->getFlashdata('success')): ?>
                <div class="alert alert-success alert-dismissible fade show" role="alert">
                    <?= session()->getFlashdata('success') ?>

                    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
                </div>
            <?php endif; ?>

            <?php if (session()->getFlashdata('error')): ?>
                <div class="alert alert-danger alert-dismissible fade show" role="alert">
                    <?= session()->getFlashdata('error') ?>

                    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
                </div>
            <?php endif; ?>
            <!-- Header -->
            <div class="d-flex justify-content-between align-items-center mb-4">
                <div>
                    <h2 class="fw-bold mb-1">Data Pasien</h2>
                    <p class="text-secondary mb-0">
                        Tata Kelola Informasi dan Data Pasien Rumah Sakit
                    </p>
                </div>

                <a href="<?= base_url('patients/create') ?>" class="btn btn-primary">
                    + Tambah Pasien
                </a>
            </div>

            <!-- Tabel Pasien -->
            <div class="card border-0 shadow-sm">
                <div class="card-header bg-white py-3">
                    <h5 class="mb-0 fw-semibold">Daftar Pasien</h5>
                </div>

                <div class="card-body">

                    <div class="table-responsive">
                        <table class="table table-hover align-middle">

                            <thead class="table-light">
                                <tr>
                                    <th>No</th>
                                    <th>No. Rekam Medis</th>
                                    <th>Nama Pasien</th>
                                    <th>Tanggal Lahir</th>
                                    <th>Gender</th>
                                    <th>Alamat</th>
                                    <th>No. Telepon</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>

                            <tbody>
                                <?php $no = 1 ?>

                                <?php foreach ($patients as $patient): ?>
                                    <tr>
                                        <td><?= $no++ ?></td>

                                        <td>
                                            <span class="badge text-bg-primary">
                                                <?= esc($patient['medical_record_number']) ?>
                                            </span>
                                        </td>

                                        <td class="fw-semibold">
                                            <?= esc($patient['patient_name']) ?>
                                        </td>

                                        <td>
                                            <?= esc($patient['birth_date']) ?>
                                        </td>

                                        <td>
                                            <?= esc($patient['gender']) ?>
                                        </td>

                                        <td>
                                            <?= esc($patient['address']) ?>
                                        </td>

                                        <td>
                                            <?= esc($patient['phone_number']) ?>
                                        </td>

                                        <td>
                                            <a href="<?= base_url('patients/edit/' . $patient['patient_id']) ?>"
                                                class="btn btn-warning btn-sm">
                                                Edit
                                            </a>

                                            <form action="<?= base_url('patients/delete/' . $patient['patient_id']) ?>"
                                                method="post" class="d-inline">

                                                <?= csrf_field() ?>

                                                <button type="submit" class="btn btn-danger btn-sm">
                                                    Hapus
                                                </button>
                                            </form>
                                        </td>
                                    </tr>
                                <?php endforeach; ?>

                                <?php if (empty($patients)): ?>
                                    <tr>
                                        <td colspan="7" class="text-center text-secondary py-4">
                                            Belum ada data pasien.
                                        </td>
                                    </tr>
                                <?php endif; ?>

                            </tbody>

                        </table>
                    </div>
                </div>
            </div>
        </main>

    </div>

    <?= $this->include('layouts/footer') ?>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></scipt >

</body >