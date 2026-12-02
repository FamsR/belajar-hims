<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Edit Pasien - HIMS</title>

    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
</head>

<body class="bg-light d-flex flex-column min-vh-100">

    <?= $this->include("layouts/header") ?>

    <div class="d-flex flex-grow-1">

        <?= $this->include("layouts/sidebar") ?>

        <main class="flex-grow-1 p-4">

            <h3 class="mb-4">Edit Data Pasien</h3>

            <div class="card shadow-sm">
                <div class="card-body">

                    <form action="<?= base_url("patients/update/" . $patient["patient_id"]) ?>" method="post">

                        <?= csrf_field() ?>

                        <div class="mb-3">
                            <label class="form-label">Nomor Rekam Medis</label>
                            <input type="text" class="form-control"
                                value="<?= esc($patient['medical_record_number']) ?>" disabled>
                            <small class="text-muted">
                                Nomor Rekam Medis Tidak Dapat Diubah
                            </small>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Nama Pasien</label>
                            <input type="text" name="patient_name" class="form-control"
                                value="<?= esc($patient["patient_name"]) ?>" required>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Tanggal Lahir</label>
                            <input type="text" name="birth_date" class="form-control"
                                value="<?= esc($patient["birth_date"]) ?>" required>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Jenis Kelamin</label>
                            <select name="gender" class="form-select">
                                <option value="Laki-Laki" <?= $patient['gender'] == 'Laki-Laki' ? 'selected' : '' ?>>
                                    Laki-Laki </option>
                                <option value="Perempuan" <?= $patient['gender'] == 'Perempuan' ? 'selected' : '' ?>>
                                    Perempuan </option>
                            </select>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Alamat</label>
                            <textarea name="address" class="form-control"
                                rows="3"><?= esc($patient['address']) ?></textarea>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Nomor Telepon</label>
                            <input type="text" name="phone_number" class="form-control"
                                value="<?= esc($patient["phone_number"]) ?>" required>
                        </div>

                        <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
                        <a href="<?= base_url("patients") ?>" class="btn btn-secondary">Batal</a>
                    </form>

                </div>
            </div>


        </main>
    </div>

    <?= $this->include('layouts/footer') ?>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

</body>

</html>